import { isSameJson } from "@splayflo/sync";
import {
  GENERATION_PROTOCOL,
  MAX_STORED_MEDIA_BYTES,
  STORED_MEDIA_TYPES,
} from "@splayflo/wire";
import { sha256Blob } from "@/assets/sha256Blob";
import { MEDIA_GC_LOCK } from "@/storage/constants";
import { createGenerationCommandQueue } from "./createGenerationOutbox";
import {
  type GenerationOutboxBackend,
  type GenerationOutboxOptions,
  type GenerationOutboxWrite,
  generationCommandKey,
} from "./generationOutboxBackend";
import { isProtectedGenerationDiagnostic } from "./isProtectedGenerationDiagnostic";
import { protectedGenerationDatabaseName } from "./protectedGenerationDatabaseName";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type {
  ProtectedGenerationCommand,
  ProtectedGenerationTargetReservation,
} from "./protectedGenerationTypes";
import { isGenerationStoreId } from "./readGenerationCommand";
import { releaseProtectedGenerationInputs } from "./releaseProtectedGenerationInputs";
import type { GenerationCommand, GenerationCommandSession } from "./types";

type Submit = Extract<GenerationCommand, { operation: "submit" }>;
type VerifiedSession = GenerationCommandSession & { signal?: AbortSignal };

export type ProtectedGenerationOutboxOptions = GenerationOutboxOptions & {
  /** The authenticated, caught-up scope with the protected capability. */
  currentSession: () => VerifiedSession | null;
  /** Retain a Stop locally through ordinary disconnection in its last verified world. */
  canQueueStop?: (world: string) => boolean;
  /** A local-only read. Server ownership is checked in the sender. */
  readLocalMedia: (world: string, hash: string) => Promise<Blob | undefined>;
  /** Drain any relevant canvas writes before entering person coordination. */
  beforeEnqueueLock?: (command: Submit) => Promise<void>;
  /** Compare the exact committed target while holding the generation lock. */
  beforeEnqueue?: (command: Submit) => Promise<void>;
};

const OUTBOX_STORES = [
  "commands",
  "receipts",
  "uncertainty",
  "worldState",
  "inputs",
  "migration",
  "targetReservations",
] satisfies Parameters<typeof inProtectedGenerationTransaction>[1];
const INPUT_TYPES: ReadonlySet<string> = new Set(STORED_MEDIA_TYPES);

function areFileFactsEqual(command: Submit, hash: string, blob: Blob) {
  return command.intent.children.every(({ gen }) =>
    [
      ...(gen.inputMedia ?? []),
      ...(gen.request?.assets ?? []).map(({ ref }) => ref),
    ].every(
      ({ assetId, size, mime }) =>
        assetId !== hash ||
        (blob.size === size && blob.type === mime.toLowerCase())
    )
  );
}

async function verifyInput(command: Submit, hash: string, blob: Blob) {
  return (
    blob.size > 0 &&
    blob.size <= MAX_STORED_MEDIA_BYTES &&
    INPUT_TYPES.has(blob.type) &&
    areFileFactsEqual(command, hash, blob) &&
    (await sha256Blob(blob)) === hash
  );
}

function canUseTarget(
  row: GenerationCommand,
  reservations: readonly ProtectedGenerationTargetReservation[]
): boolean {
  if (row.operation === "action") {
    return true;
  }
  const target = "target" in row.intent ? row.intent.target : row.intent;
  return !reservations.some(
    ({ canvasId, kind, targets, remoteUndo }) =>
      canvasId === target.canvasId &&
      ((kind === "restore" && remoteUndo === undefined) ||
        targets.some(
          ({ nodeId, incarnation }) =>
            nodeId === target.nodeId &&
            incarnation.client === target.incarnation.client &&
            incarnation.clock === target.incarnation.clock
        ))
  );
}

function pendingRow({
  readiness: _readiness,
  ...row
}: ProtectedGenerationCommand) {
  return row;
}

function abortOnClose(tx: IDBTransaction, signal: AbortSignal) {
  const abort = () => {
    try {
      tx.abort();
    } catch {
      // The transaction already finished.
    }
  };
  const remove = () => signal.removeEventListener("abort", abort);
  signal.addEventListener("abort", abort, { once: true });
  tx.addEventListener("complete", remove, { once: true });
  tx.addEventListener("abort", remove, { once: true });
}

export function createProtectedGenerationOutbox({
  db,
  personId,
  locks = null,
  currentSession,
  canQueueStop = () => false,
  readLocalMedia,
  beforeEnqueueLock,
  beforeEnqueue,
  ...options
}: ProtectedGenerationOutboxOptions) {
  if (db.name !== protectedGenerationDatabaseName(personId)) {
    throw new Error(
      "The protected generation outbox belongs to a different person"
    );
  }

  const active = (world: string, storeId?: string) => {
    const session = currentSession();
    return session?.personId === personId &&
      session.world === world &&
      !session.signal?.aborted &&
      isGenerationStoreId(session.storeId) &&
      (storeId === undefined || storeId === session.storeId)
      ? session
      : null;
  };

  const access = (
    tx: IDBTransaction,
    world: string,
    copies: ReadonlyMap<string, Blob> = new Map(),
    opened?: VerifiedSession,
    enqueueOperation?: GenerationCommand["operation"]
  ): GenerationOutboxWrite => {
    const scope = { personId, world };
    const commands = protectedGenerationStore(tx, "commands", scope);
    const receipts = protectedGenerationStore(tx, "receipts", scope);
    const uncertainty = protectedGenerationStore(tx, "uncertainty", scope);
    const worldState = protectedGenerationStore(tx, "worldState", scope);
    const migration = protectedGenerationStore(tx, "migration", scope);
    const inputs = protectedGenerationStore(tx, "inputs", scope);
    const reservations = protectedGenerationStore(
      tx,
      "targetReservations",
      scope
    );
    const getState = async () => (await worldState.get([world])) ?? scope;
    const hasServerMode = async () =>
      (await worldState.get([world]))?.serverMode === GENERATION_PROTOCOL;
    const matches = (storeId?: string) => {
      const fresh = active(world, storeId);
      return (
        locks !== null &&
        fresh !== null &&
        (opened === undefined ||
          (opened.storeId === fresh.storeId && opened.signal === fresh.signal))
      );
    };
    const canStopOffline = () => {
      const fresh = currentSession();
      return (
        enqueueOperation === "stop" &&
        (fresh === null ||
          (fresh.personId === personId && fresh.world === world)) &&
        canQueueStop(world)
      );
    };
    const save = async (row: GenerationCommand, method: "add" | "put") => {
      const key = generationCommandKey(row);
      const existing = await commands.get(key);
      const stage = await migration.get(key);
      if (
        !(matches() || (row.operation === "stop" && canStopOffline())) ||
        (existing !== null && existing.readiness.phase !== "ready") ||
        (stage !== null && stage.status !== "complete")
      ) {
        throw new Error("Generation command requires owner recovery");
      }
      if (
        (existing === null || row.operation !== existing.operation) &&
        !canUseTarget(row, await reservations.getAll())
      ) {
        throw new Error("The generation target has a pending local change");
      }
      if (existing === null && row.operation === "submit") {
        for (const [hash, blob] of copies) {
          const prior = await inputs.get([world, hash]);
          if (prior === null) {
            await inputs.add({ ...scope, hash, blob });
          } else if (
            prior.blob.size !== blob.size ||
            prior.blob.type !== blob.type
          ) {
            throw new Error("Saved generation input file facts do not match");
          }
        }
      }
      await commands[method]({
        ...row,
        readiness: existing?.readiness ?? {
          phase: "ready",
          retirementToken: null,
        },
      });
    };
    return {
      getCommand: async (key, runnable = false) => {
        const row = await commands.get(key);
        if (
          !runnable &&
          enqueueOperation !== undefined &&
          (enqueueOperation !== "action" || key.length === 3) &&
          row !== null &&
          row.readiness.phase !== "ready"
        ) {
          throw new Error("Generation command requires owner recovery");
        }
        return row === null ||
          (runnable && (!matches() || row.readiness.phase !== "ready"))
          ? null
          : pendingRow(row);
      },
      listCommands: async (runnable) => {
        if (runnable && !matches()) {
          return [];
        }
        const [rows, held, stages] = await Promise.all([
          commands.getAll(),
          runnable ? reservations.getAll() : [],
          runnable ? migration.getAll() : [],
        ]);
        const unresolved = new Set(
          stages.flatMap(({ world: stageWorld, batchId, commandId, status }) =>
            status === "complete"
              ? []
              : [
                  JSON.stringify(
                    commandId === undefined
                      ? [stageWorld, batchId]
                      : [stageWorld, batchId, commandId]
                  ),
                ]
          )
        );
        return rows
          .filter(
            (row) =>
              !runnable ||
              (matches() &&
                row.readiness.phase === "ready" &&
                !unresolved.has(JSON.stringify(generationCommandKey(row))) &&
                canUseTarget(row, held))
          )
          .map(pendingRow);
      },
      readReceipt: receipts.get,
      hasArchived: async (key) => {
        const [archived, stage] = await Promise.all([
          uncertainty.get(key),
          migration.get(key),
        ]);
        return (
          archived !== null ||
          (stage !== null &&
            (stage.status !== "complete" || stage.discarded === true))
        );
      },
      hasServerMode,
      hasObservedGeneration: async () =>
        (await worldState.get([world]))?.observedGeneration === true,
      canUseServerMode: async (storeId, enqueue) =>
        (await hasServerMode()) &&
        (matches(storeId) || (enqueue === "stop" && canStopOffline())),
      addCommand: (row) => save(row, "add"),
      putCommand: (row) => save(row, "put"),
      deleteCommand: async (row) => {
        await commands.delete(generationCommandKey(row));
        await releaseProtectedGenerationInputs(tx, scope, row.assetIds);
      },
      archiveCommand: uncertainty.add,
      putReceipt: (key, receipt) => {
        const [_, batchId, commandId] = key;
        if (batchId === undefined) {
          throw new Error("Missing protected generation receipt identity");
        }
        return receipts.put({
          ...scope,
          batchId,
          ...(commandId === undefined ? {} : { commandId }),
          ...receipt,
        });
      },
      recordServerMode: async () => {
        if (!matches()) {
          throw new Error(
            "Cannot record server generation mode for an unmatched world"
          );
        }
        await worldState.put({
          ...(await getState()),
          serverMode: GENERATION_PROTOCOL,
        });
      },
      recordObservedGeneration: async () => {
        const state = await worldState.get([world]);
        if (!matches() || state?.observedGeneration === true) {
          return false;
        }
        await worldState.put({ ...scope, ...state, observedGeneration: true });
        return true;
      },
      canAttempt: async (row) => {
        const [held, stage] = await Promise.all([
          reservations.getAll(),
          migration.get(generationCommandKey(row)),
        ]);
        return (
          matches() &&
          (stage === null || stage.status === "complete") &&
          canUseTarget(row, held)
        );
      },
    };
  };

  const backend: GenerationOutboxBackend = {
    inputRetention: "protected",
    read: (world, work) => work(access(db.transaction(OUTBOX_STORES), world)),
    edit: async (world, signal, work, enqueue) => {
      if (locks === null) {
        throw new Error("Protected generation requires person coordination");
      }
      const opened = active(world);
      const offlineStop = enqueue?.operation === "stop" && canQueueStop(world);
      if (opened === null && !offlineStop) {
        throw new Error("Protected generation requires the matched session");
      }
      const writeSignal =
        opened?.signal === undefined
          ? signal
          : AbortSignal.any([signal, opened.signal]);
      const submit = enqueue?.operation === "submit" ? enqueue.command : null;
      if (submit !== null && beforeEnqueueLock !== undefined) {
        await beforeEnqueueLock(submit);
      }
      return await locks.request(
        protectedGenerationLockName(personId),
        { signal: writeSignal },
        async () => {
          writeSignal.throwIfAborted();
          if (submit !== null && beforeEnqueue !== undefined) {
            await beforeEnqueue(submit);
          }
          const save = async () => {
            const copies = new Map<string, Blob>();
            if (submit !== null) {
              for (const hash of submit.assetIds) {
                writeSignal.throwIfAborted();
                const blob = await readLocalMedia(world, hash);
                if (
                  blob !== undefined &&
                  (await verifyInput(submit, hash, blob))
                ) {
                  copies.set(hash, blob);
                }
              }
            }
            writeSignal.throwIfAborted();
            return await inProtectedGenerationTransaction(
              db,
              OUTBOX_STORES,
              (tx) => {
                abortOnClose(tx, writeSignal);
                return work(
                  access(
                    tx,
                    world,
                    copies,
                    opened ?? undefined,
                    enqueue?.operation
                  )
                );
              }
            );
          };
          return submit !== null && submit.assetIds.length > 0
            ? await locks.request(MEDIA_GC_LOCK, { signal: writeSignal }, save)
            : await save();
        }
      );
    },
  };

  const queue = createGenerationCommandQueue({ personId, ...options }, backend);
  return {
    ...queue,
    listDiagnostics: async (world: string) => {
      const tx = db.transaction(["commands", "migration"]);
      const scope = { personId, world };
      const [rows, stages] = await Promise.all([
        protectedGenerationStore(tx, "commands", scope).getAll(),
        protectedGenerationStore(tx, "migration", scope).getAll(),
      ]);
      const unresolved = stages.filter(({ status }) => status !== "complete");
      return {
        commands: rows.filter(
          (row) =>
            isProtectedGenerationDiagnostic(row) ||
            unresolved.some(
              (stage) =>
                stage.batchId === row.batchId &&
                stage.commandId ===
                  (row.operation === "action"
                    ? row.action.commandId
                    : undefined)
            )
        ),
        stages: unresolved,
      };
    },
    readInput: async (
      world: string,
      hash: string,
      command: GenerationCommand
    ) => {
      const session = active(world);
      if (
        queue.signal.aborted ||
        session === null ||
        command.personId !== personId ||
        command.world !== world ||
        command.operation !== "submit" ||
        !command.assetIds.includes(hash)
      ) {
        return undefined;
      }
      const read = async (includeBlob: boolean) => {
        const tx = db.transaction(["commands", "inputs", "migration"]);
        const scope = { personId, world };
        const key = generationCommandKey(command);
        const [row, stage] = await Promise.all([
          protectedGenerationStore(tx, "commands", scope).get(key),
          protectedGenerationStore(tx, "migration", scope).get(key),
        ]);
        const current = active(world, session.storeId);
        if (
          queue.signal.aborted ||
          current === null ||
          current.signal !== session.signal ||
          (stage !== null && stage.status !== "complete") ||
          row?.readiness.phase !== "ready" ||
          row.revision !== command.revision ||
          row.operation !== "submit" ||
          !isSameJson(row.intent, command.intent) ||
          !row.assetIds.includes(hash)
        ) {
          return null;
        }
        return includeBlob
          ? protectedGenerationStore(tx, "inputs", scope).get([world, hash])
          : row;
      };
      const input = await read(true);
      if (
        input === null ||
        !("blob" in input) ||
        !(await verifyInput(command, hash, input.blob)) ||
        (await read(false)) === null
      ) {
        return undefined;
      }
      return input.blob;
    },
  };
}
