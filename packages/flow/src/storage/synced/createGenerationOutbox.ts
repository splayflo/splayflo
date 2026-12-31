import { MODEL3D_CREATION_REVISION } from "@splayflo/wire";
import { isSameJson } from "@splayflo/sync";
import {
  decodeGenerationAction,
  GENERATION_PROTOCOL,
  type GenerationActionCommand,
} from "@splayflo/wire";
import { createLegacyGenerationOutboxBackend } from "./createLegacyGenerationOutboxBackend";
import {
  type GenerationEnqueue,
  type GenerationOutboxBackend,
  type GenerationOutboxOptions,
  type GenerationOutboxRead,
  type GenerationOutboxWrite,
  generationCommandKey,
} from "./generationOutboxBackend";
import {
  generationAssetIds,
  isGenerationStoreId,
  readAcceptedGeneration,
  readGenerationIntent,
  readGenerationObservation,
} from "./readGenerationCommand";
import {
  matchesGenerationObservation,
  readGenerationCommandReply,
} from "./readGenerationCommandReply";
import type {
  GenerationCommand,
  GenerationCommandSession,
  GenerationIntent,
  ObservedGeneration,
} from "./types";

function newState(personId: string, world: string, batchId: string) {
  return {
    version: GENERATION_PROTOCOL,
    personId,
    world,
    batchId,
    revision: 1,
    assetIds: [],
    firstAttempt: null,
    failures: 0,
    retryAt: 0,
    lastDiagnostic: null,
  } satisfies Omit<GenerationCommand, "operation" | "intent">;
}

export function createGenerationOutbox(options: GenerationOutboxOptions) {
  return createGenerationCommandQueue(
    options,
    createLegacyGenerationOutboxBackend(options)
  );
}

/** One person's command state machine, shared by both persistence layouts. */
export function createGenerationCommandQueue(
  {
    personId,
    canEnqueue = () => true,
    tabChannel,
  }: Omit<GenerationOutboxOptions, "db">,
  backend: GenerationOutboxBackend
) {
  const closed = new AbortController();
  const writes = new Set<Promise<unknown>>();
  const commandListeners = new Set<(world: string) => void>();
  const stopListeners = new Set<(world: string, batchId: string) => void>();
  const notifyCommand = (world: string) => {
    for (const listener of commandListeners) {
      listener(world);
    }
  };
  const notifyStop = (world: string, batchId: string) => {
    for (const listener of stopListeners) {
      listener(world, batchId);
    }
    notifyCommand(world);
  };
  const unsubscribeStop = tabChannel?.onGenerationStop(notifyStop);
  const unsubscribeSettled = tabChannel?.onGenerationSettled(notifyCommand);

  const track = <T>(write: Promise<T>): Promise<T> => {
    writes.add(write);
    const done = () => writes.delete(write);
    write.then(done, done);
    return write;
  };

  const edit = <T>(
    world: string,
    work: (store: GenerationOutboxWrite) => Promise<T>,
    enqueue?: GenerationEnqueue
  ) => {
    closed.signal.throwIfAborted();
    return track(backend.edit(world, closed.signal, work, enqueue));
  };

  const ensureWritable = async (
    store: GenerationOutboxRead,
    world: string,
    operation: GenerationCommand["operation"]
  ) => {
    if (
      !(
        (await store.canUseServerMode(undefined, operation)) &&
        canEnqueue(world, operation)
      ) ||
      closed.signal.aborted
    ) {
      throw new Error(
        "Generation commands are unavailable for this person's current world"
      );
    }
  };

  const fromObservation = (
    world: string,
    batchId: string,
    observed?: ObservedGeneration
  ) => {
    if (observed?.personId !== personId || observed.world !== world) {
      return null;
    }
    const accepted = readGenerationObservation(observed.accepted);
    return accepted?.batchId === batchId ? structuredClone(accepted) : null;
  };

  const current = async (
    store: GenerationOutboxRead,
    attempt: GenerationCommand
  ) => {
    if (attempt.personId !== personId) {
      return null;
    }
    const row = await store.getCommand(generationCommandKey(attempt), true);
    return row?.revision === attempt.revision &&
      row.operation === attempt.operation
      ? row
      : null;
  };

  return {
    personId,
    inputRetention: backend.inputRetention,
    signal: closed.signal,
    close: () => {
      closed.abort();
      unsubscribeStop?.();
      unsubscribeSettled?.();
      stopListeners.clear();
      commandListeners.clear();
    },
    onCommand: (listener: (world: string) => void) => {
      commandListeners.add(listener);
      return () => {
        commandListeners.delete(listener);
      };
    },
    idle: async () => {
      let failed = false;
      while (writes.size > 0) {
        const settled = await Promise.allSettled(writes);
        failed ||= settled.some(({ status }) => status === "rejected");
      }
      return { failed };
    },

    recordServerMode: (world: string) =>
      edit(world, (store) => store.recordServerMode()),

    hasServerMode: (world: string) =>
      backend.read(world, (store) => store.hasServerMode()),

    recordObservedGeneration: async (world: string) => {
      const changed = await edit(world, (store) =>
        store.recordObservedGeneration()
      );
      if (changed) {
        notifyCommand(world);
        tabChannel?.postGenerationSettled(world);
      }
    },

    hasObservedGeneration: (world: string) =>
      backend.read(world, (store) => store.hasObservedGeneration()),

    canSend: async ({
      personId: owner,
      world,
      storeId,
    }: GenerationCommandSession): Promise<boolean> =>
      !closed.signal.aborted &&
      owner === personId &&
      (await backend.read(world, (store) => store.canUseServerMode(storeId))),

    enqueueSubmit: async (
      world: string,
      input: GenerationIntent,
      model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION
    ): Promise<GenerationCommand> => {
      const intent = readGenerationIntent(input);
      if (intent === null) {
        throw new Error("Invalid generation submission");
      }
      const { batchId } = intent;
      const row = {
        ...newState(personId, world, batchId),
        operation: "submit",
        intent,
        assetIds: generationAssetIds(intent),
        ...(intent.kind === "model" &&
        model3dCreationRevision === MODEL3D_CREATION_REVISION
          ? { model3dCreationRevision }
          : {}),
      } satisfies GenerationCommand;
      const saved = await edit(
        world,
        async (store) => {
          await ensureWritable(store, world, "submit");
          const key = [world, batchId];
          const existing = await store.getCommand(key, true);
          if (
            existing?.operation === "submit" &&
            isSameJson(existing.intent, intent)
          ) {
            return existing;
          }
          if (
            existing !== null ||
            (await store.getCommand(key)) !== null ||
            (await store.readReceipt(key)) !== null ||
            (await store.hasArchived(key))
          ) {
            return null;
          }
          await store.addCommand(row);
          return row;
        },
        { operation: "submit", command: row }
      );
      if (saved === null) {
        throw new Error("This generation batch ID has already been used");
      }
      notifyCommand(world);
      return saved;
    },

    acknowledgeUncertainSubmit: async (
      session: GenerationCommandSession,
      expected: GenerationCommand
    ) => {
      const archived = await edit(session.world, async (store) => {
        await ensureWritable(store, session.world, "submit");
        if (
          session.personId !== personId ||
          expected.world !== session.world ||
          !(await store.canUseServerMode(session.storeId))
        ) {
          return false;
        }
        const row = await current(store, expected);
        if (
          row === null ||
          row.operation === "action" ||
          !("children" in row.intent) ||
          row.missingFromStore !== session.storeId ||
          expected.missingFromStore !== session.storeId
        ) {
          return false;
        }
        await store.archiveCommand(row);
        await store.deleteCommand(row);
        return true;
      });
      if (archived) {
        notifyStop(session.world, expected.batchId);
        tabChannel?.postGenerationStop(session.world, expected.batchId);
      }
      return archived;
    },

    enqueueStop: async (
      world: string,
      batchId: string,
      observed?: ObservedGeneration
    ) => {
      const known = fromObservation(world, batchId, observed);
      const saved = await edit(
        world,
        async (store): Promise<GenerationCommand | null> => {
          await ensureWritable(store, world, "stop");
          const key = [world, batchId];
          const prior = await store.getCommand(key);
          if (prior?.operation === "action") {
            throw new Error("Invalid generation batch command");
          }
          if (prior?.operation === "stop") {
            return prior;
          }
          const receipt = prior === null ? await store.readReceipt(key) : null;
          if (receipt?.operation === "stop") {
            return null;
          }
          const observedAccepted =
            receipt === null ? known : readAcceptedGeneration(receipt.reply);
          const intent =
            prior?.operation === "submit" ? prior.intent : observedAccepted;
          if (intent === null) {
            return null;
          }
          const row = {
            ...newState(personId, world, batchId),
            operation: "stop",
            intent,
            revision: (prior?.revision ?? receipt?.revision ?? 0) + 1,
            assetIds: [
              ...new Set([
                ...generationAssetIds(intent),
                ...(known === null ? [] : generationAssetIds(known)),
                ...(prior?.assetIds ?? receipt?.assetIds ?? []),
              ]),
            ],
            firstAttempt: prior?.firstAttempt ?? null,
          } satisfies GenerationCommand;
          await store.putCommand(row);
          return row;
        },
        { operation: "stop" }
      );
      if (saved !== null) {
        notifyStop(world, batchId);
        tabChannel?.postGenerationStop(world, batchId);
      }
      return saved;
    },

    enqueueAction: async (
      world: string,
      observed: ObservedGeneration,
      input: GenerationActionCommand,
      retrySession?: GenerationCommandSession
    ) => {
      const accepted =
        observed.personId === personId && observed.world === world
          ? readGenerationObservation(observed.accepted)
          : null;
      const action = decodeGenerationAction(input);
      if (
        action === null ||
        accepted === null ||
        !accepted.runs.some(({ runId }) => runId === action.runId)
      ) {
        return Promise.reject(new Error("Invalid generation recovery action"));
      }
      const intent = structuredClone(accepted);
      const { batchId } = intent;
      const saved = await edit(
        world,
        async (store): Promise<GenerationCommand | null> => {
          await ensureWritable(store, world, "action");
          if (
            retrySession !== undefined &&
            (retrySession.personId !== personId ||
              retrySession.world !== world ||
              !isGenerationStoreId(retrySession.storeId) ||
              !(await store.canUseServerMode(retrySession.storeId)))
          ) {
            throw new Error("Cannot verify the current generation store.");
          }
          const key = [world, batchId, action.commandId];
          const existing = await store.getCommand(key);
          if (
            existing?.operation === "action" &&
            isSameJson(existing.action, action)
          ) {
            if (retrySession === undefined) {
              return existing;
            }
            if (!matchesGenerationObservation(existing.intent, intent)) {
              throw new Error("Cannot confirm the original generation.");
            }
            const retryStoreId =
              existing.firstAttempt !== null &&
              existing.firstAttempt.storeId !== retrySession.storeId
                ? retrySession.storeId
                : undefined;
            if (
              retryStoreId === existing.retryStoreId &&
              existing.retryAt !== null
            ) {
              return existing;
            }
            const { retryStoreId: _previousStore, ...prior } = existing;
            const retry = {
              ...prior,
              ...(retryStoreId === undefined ? {} : { retryStoreId }),
              revision: existing.revision + 1,
              failures: 0,
              retryAt: 0,
              lastDiagnostic: null,
            } satisfies GenerationCommand;
            await store.putCommand(retry);
            return retry;
          }
          const receipt = await store.readReceipt(key);
          if (
            receipt?.reply.status === "action" &&
            receipt.reply.action === action.action &&
            receipt.reply.runId === action.runId
          ) {
            return null;
          }
          if (existing !== null || receipt !== null) {
            throw new Error("This generation action ID has already been used");
          }
          const batchKey = [world, batchId];
          const batch = await store.getCommand(batchKey);
          const batchReceipt = await store.readReceipt(batchKey);
          const row = {
            ...newState(personId, world, batchId),
            operation: "action",
            intent,
            action,
            assetIds: [
              ...new Set([
                ...generationAssetIds(intent),
                ...(batch?.assetIds ?? []),
                ...(batchReceipt?.assetIds ?? []),
              ]),
            ],
          } satisfies GenerationCommand;
          await store.addCommand(row);
          return row;
        },
        { operation: "action" }
      );
      if (saved !== null) {
        notifyCommand(world);
      }
      return saved;
    },

    /** Cancel an in-flight submit pass as soon as a newer Stop commits. */
    watchSubmit: async (
      expected: Extract<GenerationCommand, { operation: "submit" }>
    ) => {
      const superseded = new AbortController();
      const listener = (world: string, batchId: string) => {
        if (world === expected.world && batchId === expected.batchId) {
          superseded.abort();
        }
      };
      const unwatch = () => {
        stopListeners.delete(listener);
      };
      stopListeners.add(listener);
      try {
        // Close the gap between the sender listing the row and subscribing.
        if (
          (await backend.read(expected.world, (store) =>
            current(store, expected)
          )) === null
        ) {
          superseded.abort();
        }
        return { signal: superseded.signal, unwatch };
      } catch (error) {
        unwatch();
        throw error;
      }
    },

    list: (world: string) =>
      backend.read(world, (store) => store.listCommands(false)),

    listRunnable: (world: string) =>
      backend.read(world, (store) => store.listCommands(true)),

    receipt: async (world: string, batchId: string, commandId?: string) => {
      const key =
        commandId === undefined
          ? [world, batchId]
          : [world, batchId, commandId];
      return backend.read(
        world,
        async (store) => (await store.readReceipt(key))?.reply ?? null
      );
    },

    beginAttempt: (
      session: GenerationCommandSession,
      expected: GenerationCommand,
      resume: boolean,
      at: number,
      confirmedStop = false,
      confirmedAction = false
    ) =>
      edit(session.world, async (store): Promise<GenerationCommand | null> => {
        if (
          session.personId !== personId ||
          session.world !== expected.world ||
          !isGenerationStoreId(session.storeId) ||
          !(await store.canUseServerMode(session.storeId))
        ) {
          return null;
        }
        const row = await current(store, expected);
        if (
          row === null ||
          !(await store.canAttempt(row)) ||
          (!resume && (row.retryAt === null || row.retryAt > at)) ||
          (row.firstAttempt !== null &&
            row.firstAttempt.storeId !== session.storeId &&
            !(
              isSameJson(row.firstAttempt, expected.firstAttempt) &&
              ((confirmedStop && row.operation === "stop") ||
                (confirmedAction &&
                  row.operation === "action" &&
                  row.retryStoreId === session.storeId))
            ))
        ) {
          return null;
        }
        if (row.firstAttempt !== null) {
          return row;
        }
        const bound = {
          ...row,
          firstAttempt: { storeId: session.storeId, at },
        };
        await store.putCommand(bound);
        return bound;
      }),

    noteFailure: async (
      attempt: GenerationCommand,
      update: Pick<
        GenerationCommand,
        "failures" | "retryAt" | "lastDiagnostic" | "missingFromStore"
      >
    ) => {
      const newlyParked = await edit(attempt.world, async (store) => {
        const row = await current(store, attempt);
        if (
          row?.failures === attempt.failures &&
          row.retryAt === attempt.retryAt &&
          row.lastDiagnostic === attempt.lastDiagnostic &&
          row.missingFromStore === attempt.missingFromStore &&
          isSameJson(row.firstAttempt, attempt.firstAttempt)
        ) {
          const { missingFromStore: _previousMissing, ...prior } = row;
          await store.putCommand({ ...prior, ...update });
          return (
            update.retryAt === null &&
            (row.lastDiagnostic !== update.lastDiagnostic ||
              row.retryAt !== null ||
              row.missingFromStore !== update.missingFromStore)
          );
        }
        return false;
      });
      if (newlyParked) {
        notifyCommand(attempt.world);
        tabChannel?.postGenerationSettled(attempt.world);
      }
    },

    settle: async (
      expected: GenerationCommand,
      value: unknown,
      signal?: AbortSignal
    ): Promise<"invalid" | "stale" | "settled"> => {
      // Digest computation must finish before the IndexedDB transaction opens.
      const attempt = structuredClone(expected);
      const validated = await readGenerationCommandReply(attempt, value);
      if (validated === null) {
        return "invalid";
      }
      const reply = structuredClone(validated);
      if (closed.signal.aborted || signal?.aborted) {
        return "stale";
      }
      const result = await edit(attempt.world, async (store) => {
        if (
          !(await store.canUseServerMode()) ||
          closed.signal.aborted ||
          signal?.aborted
        ) {
          return "stale";
        }
        const row = await current(store, attempt);
        if (
          row !== null &&
          !closed.signal.aborted &&
          !signal?.aborted &&
          isSameJson(row.firstAttempt, attempt.firstAttempt) &&
          isSameJson(row.intent, attempt.intent) &&
          (row.operation !== "action" ||
            (attempt.operation === "action" &&
              isSameJson(row.action, attempt.action)))
        ) {
          await store.putReceipt(generationCommandKey(row), {
            revision: row.revision,
            operation: row.operation,
            reply,
            // A later Stop/action may still need the original input references.
            assetIds: row.operation === "action" ? [] : row.assetIds,
          });
          await store.deleteCommand(row);
          return "settled";
        }
        return "stale";
      });
      if (result === "settled") {
        notifyCommand(attempt.world);
        tabChannel?.postGenerationSettled(attempt.world);
      }
      return result;
    },
  };
}
