import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  canvasDocId,
  readNodeIncarnation,
} from "@splayflo/sync";
import type { GenerationTarget } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import type * as Y from "yjs";
import type { StructuralHistoryStep } from "@/canvasHistory/types";
import { SyncRemoteError } from "@/storage/errors";
import type { LockManagerLike } from "@/storage/types";
import {
  SYNC_DELETED_STORE,
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_META_WORLD_KEY,
  SYNC_ROWS_STORE,
} from "./constants";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import { holdLocalGenerationReservation } from "./localGenerationReservationLock";
import { openProtectedGenerationDatabase } from "./openProtectedGenerationDatabase";
import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  type ProtectedGenerationStoreName,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type { ProtectedGenerationTargetReservation } from "./protectedGenerationTypes";
import { legacyGenerationStores } from "./readLegacyGenerationSources";
import {
  type ExactGenerationTarget,
  type GenerationTargetEvidence,
  hasGenerationProjectionGuard,
  hasPendingGenerationCommand,
  hasUnprojectedGenerationReceipt,
  readPendingGenerationEvidence,
  targetIncarnationMatches,
} from "./readPendingGenerationTargets";
import { reconcileLocalGenerationReservations } from "./reconcileLocalGenerationReservations";
import type { ProtectVersionRestore } from "./restoreVersionInTab";
import type {
  PersonDatabase,
  RowQueue,
  SyncClient,
  TabLiveDocs,
} from "./types";

function canvasFlaggedDeleted(doc: Y.Doc): boolean {
  return doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) === true;
}

/** The generation writer calls this under the generation lock, after draining local writes. */
export async function readCommittedGenerationTarget(
  db: IDBDatabase,
  target: Omit<GenerationTarget, "kind">
): Promise<boolean> {
  const tx = db.transaction([SYNC_ROWS_STORE, SYNC_DELETED_STORE]);
  if (await isCanvasDeleted(tx, target.canvasId)) {
    return false;
  }
  const { doc } = await loadDocFromRows(tx, canvasDocId(target.canvasId), {
    held: true,
  });
  try {
    return !canvasFlaggedDeleted(doc) && targetIncarnationMatches(doc, target);
  } finally {
    doc.destroy();
  }
}

function liveTargets(
  docs: readonly Y.Doc[],
  nodeIds?: readonly string[]
): ExactGenerationTarget[] {
  const targets = new Map<string, ExactGenerationTarget>();
  for (const doc of docs) {
    for (const [nodeId, node] of doc.getMap(CANVAS_NODES)) {
      if (nodeIds?.includes(nodeId) === false) {
        continue;
      }
      const incarnation = readNodeIncarnation(node);
      if (incarnation === null) {
        throw new Error("Unreadable generation target in the canvas");
      }
      targets.set(
        JSON.stringify([nodeId, incarnation.client, incarnation.clock]),
        {
          nodeId,
          incarnation,
        }
      );
    }
  }
  return [...targets.values()];
}

const stores = [
  "commands",
  "receipts",
  "uncertainty",
  "migration",
] satisfies ProtectedGenerationStoreName[];

type ActiveReservation = {
  record: ProtectedGenerationTargetReservation;
  endHold: (() => Promise<void>) | null;
};

type GuardedCanvas = {
  blocked: boolean;
  deleted: boolean;
  protectionPresent: boolean;
  world: string | undefined;
  targets: readonly ExactGenerationTarget[];
  allTargetsCommitted: boolean;
};

const GENERATION_ACTIVE =
  "Stop or dismiss unresolved generation work before changing this canvas";

export function createCanvasGenerationGuard({
  current,
  locks,
  indexedDB,
  localStorage,
  enabled,
  mayWrite,
}: {
  current: {
    personId: string;
    database: Pick<PersonDatabase, "db">;
    live: Pick<
      TabLiveDocs,
      "get" | "captureHistoryRow" | "captureNodeRemovalRows"
    >;
    queue: Pick<RowQueue, "idle" | "untilFailure">;
    client: Pick<SyncClient, "serverCopy">;
  };
  locks: LockManagerLike | null;
  indexedDB: IDBFactory;
  localStorage: Storage;
  /** The compatible, verified generation session permits new protected records. */
  enabled: (world: string) => boolean;
  mayWrite: () => boolean;
}) {
  const { personId, live, queue, client } = current;
  const { db } = current.database;
  const openOptions = { personId, indexedDB, localStorage };

  const inspect = async (
    canvasId: string,
    nodeIds?: readonly string[],
    own?: ProtectedGenerationTargetReservation,
    exact?: readonly ExactGenerationTarget[]
  ): Promise<GuardedCanvas> => {
    const protectedDatabase =
      await openProtectedGenerationDatabaseToLook(openOptions);
    try {
      // Reconcile any crashed editor before reading the canvas that this action will use.
      const reservations =
        protectedDatabase === null
          ? []
          : await reconcileLocalGenerationReservations({
              syncDb: db,
              protectedDb: protectedDatabase.db,
              locks,
              personId,
              canvasId,
            });
      const docId = canvasDocId(canvasId);
      const tx = db.transaction([
        SYNC_ROWS_STORE,
        SYNC_DELETED_STORE,
        ...legacyGenerationStores(db),
      ]);
      const rawWorld: unknown = await promisifyRequest(
        tx.objectStore(SYNC_META_STORE).get(SYNC_META_WORLD_KEY)
      );
      if (
        rawWorld !== undefined &&
        (typeof rawWorld !== "string" || rawWorld === "")
      ) {
        throw new Error("Unreadable generation world for this canvas");
      }
      const { doc } = await loadDocFromRows(tx, docId, { held: true });
      try {
        const deleted =
          canvasFlaggedDeleted(doc) || (await isCanvasDeleted(tx, canvasId));
        const open = live.get(docId);
        const docs = open === null ? [doc] : [doc, open];
        const evidence: GenerationTargetEvidence = { canvasId, docs, nodeIds };
        const legacy = await readPendingGenerationEvidence(
          tx,
          personId,
          rawWorld,
          evidence
        );
        let blocked = legacy || hasGenerationProjectionGuard(evidence);
        const targets = deleted ? [] : liveTargets(docs, nodeIds);
        const allTargetsCommitted = (exact ?? targets).every((target) =>
          targetIncarnationMatches(doc, target)
        );
        if (protectedDatabase !== null) {
          const protectedTx = protectedDatabase.db.transaction(stores);
          const scope = { personId, world: rawWorld };
          const [commands, receipts, uncertainty, migration] =
            await Promise.all([
              protectedGenerationStore(protectedTx, "commands", scope).getAll(),
              protectedGenerationStore(protectedTx, "receipts", scope).getAll(),
              protectedGenerationStore(
                protectedTx,
                "uncertainty",
                scope
              ).getAll(),
              protectedGenerationStore(
                protectedTx,
                "migration",
                scope
              ).getAll(),
            ]);
          blocked ||=
            migration.some(
              (row) =>
                row.status !== "complete" &&
                (row.conflictingCommands?.length ?? 0) === 0 &&
                ![...commands, ...uncertainty].some(
                  (command) =>
                    command.batchId === row.batchId &&
                    (command.operation === "action"
                      ? command.action.commandId
                      : undefined) === row.commandId
                ) &&
                !receipts.some(
                  (receipt) =>
                    receipt.batchId === row.batchId &&
                    receipt.commandId === row.commandId
                )
            ) ||
            [
              ...commands,
              ...migration.flatMap((row) => row.conflictingCommands ?? []),
            ].some((row) => hasPendingGenerationCommand(row, evidence)) ||
            receipts.some((row) =>
              hasUnprojectedGenerationReceipt(row.reply, evidence)
            ) ||
            reservations.some(
              (row) =>
                (rawWorld === undefined || row.world === rawWorld) &&
                row.reservationId !== own?.reservationId &&
                row.canvasId === canvasId &&
                ((row.kind === "restore" && row.remoteUndo === undefined) ||
                  nodeIds === undefined ||
                  row.targets.some(
                    (target) =>
                      nodeIds.includes(target.nodeId) &&
                      docs.some((candidate) =>
                        targetIncarnationMatches(candidate, target)
                      )
                  ))
            );
        }
        return {
          blocked,
          world: rawWorld,
          targets,
          deleted,
          protectionPresent: protectedDatabase !== null,
          allTargetsCommitted,
        };
      } finally {
        doc.destroy();
      }
    } finally {
      protectedDatabase?.close();
    }
  };

  const locked = async <T>(work: () => Promise<T>): Promise<T> => {
    if (locks === null) {
      const existing = await openProtectedGenerationDatabaseToLook(openOptions);
      existing?.close();
      if (existing !== null) {
        throw new Error("The browser cannot coordinate protected generation");
      }
      return await work();
    }
    return await locks.request(
      protectedGenerationLockName(personId),
      {},
      (lock) => {
        if (lock === null) {
          throw new Error(
            "The browser could not coordinate protected generation"
          );
        }
        return work();
      }
    );
  };

  const addReservation = async (
    world: string,
    canvasId: string,
    kind: ProtectedGenerationTargetReservation["kind"],
    targets: readonly ExactGenerationTarget[],
    remoteUndo?: ProtectedGenerationTargetReservation["remoteUndo"]
  ): Promise<ActiveReservation> => {
    if (locks === null || !enabled(world)) {
      throw new Error("Protected generation coordination is unavailable");
    }
    const reservationId = crypto.randomUUID();
    const endHold =
      kind === "restore" && remoteUndo === undefined
        ? null
        : await holdLocalGenerationReservation(locks, personId, reservationId);
    const record: ProtectedGenerationTargetReservation = {
      personId,
      world,
      canvasId,
      kind,
      targets,
      reservationId,
      ...(endHold === null ? {} : { liveness: true }),
      ...(remoteUndo === undefined ? {} : { remoteUndo }),
    };
    try {
      const database = await openProtectedGenerationDatabase(openOptions);
      try {
        await inProtectedGenerationTransaction(
          database.db,
          ["targetReservations"],
          (tx) =>
            protectedGenerationStore(tx, "targetReservations", record).add(
              record
            )
        );
        return { record, endHold };
      } finally {
        database.close();
      }
    } catch (error) {
      await endHold?.();
      throw error;
    }
  };

  const release = async (
    reservation: ProtectedGenerationTargetReservation
  ): Promise<void> => {
    const database = await openProtectedGenerationDatabaseToLook(openOptions);
    if (database === null) {
      return;
    }
    try {
      await inProtectedGenerationTransaction(
        database.db,
        ["targetReservations"],
        (tx) =>
          protectedGenerationStore(
            tx,
            "targetReservations",
            reservation
          ).delete([reservation.world, reservation.reservationId])
      );
    } finally {
      database.close();
    }
  };

  const assertWritable = () => {
    if (!mayWrite()) {
      throw new Error("Protected generation recovery is in progress");
    }
  };

  const cancelReservation = async ({ record, endHold }: ActiveReservation) => {
    try {
      await release(record);
    } finally {
      await endHold?.();
    }
  };

  const settleRemoteReservation =
    ({ record, endHold }: ActiveReservation) =>
    async () => {
      try {
        await locked(() => release(record));
      } finally {
        await endHold?.();
      }
    };

  const hasPending = async (
    canvasId: string,
    nodeIds?: readonly string[]
  ): Promise<boolean> => (await inspect(canvasId, nodeIds)).blocked;

  const settleRemoval = (
    { record, endHold }: ActiveReservation,
    committed: Promise<void> | null,
    changed: readonly ExactGenerationTarget[]
  ) => {
    // Remain reserved through a failed batch's retry even after the UI hears its failure.
    const { canvasId } = record;
    const nodeIds = record.targets.map(({ nodeId }) => nodeId);
    const settled = (committed ?? Promise.resolve())
      .then(() =>
        locked(async () => {
          const state = await inspect(canvasId, nodeIds, record);
          const oldTargetStillCommitted = (
            await Promise.all(
              changed.map((target) =>
                readCommittedGenerationTarget(db, { canvasId, ...target })
              )
            )
          ).some(Boolean);
          if (state.deleted || !(state.blocked || oldTargetStillCommitted)) {
            await release(record);
          }
        })
      )
      .finally(() => endHold?.());
    return queue.untilFailure(settled);
  };

  const history = async (
    canvasId: string,
    step: StructuralHistoryStep
  ): Promise<void> => {
    const docId = canvasDocId(canvasId);
    if ((await queue.idle()).failed) {
      throw new Error("The last canvas change is still unsaved");
    }
    const nodeIds = step.targets.map(({ nodeId }) => nodeId);
    const result = await locked(async () => {
      const state = await inspect(canvasId, nodeIds, undefined, step.targets);
      if (state.blocked) {
        throw new Error(GENERATION_ACTIVE);
      }
      if (state.deleted || !state.allTargetsCommitted) {
        throw new Error("The canvas changed before the history action");
      }
      assertWritable();
      const reservation =
        state.world !== undefined && enabled(state.world)
          ? await addReservation(state.world, canvasId, step.kind, step.targets)
          : null;
      if (!mayWrite()) {
        if (reservation !== null) {
          await cancelReservation(reservation);
        }
        assertWritable();
      }
      const outcome: { failure?: { error: unknown } } = {};
      let committed: Promise<void> | null;
      try {
        ({ committed } = live.captureHistoryRow(docId, {
          ...step,
          apply: () => {
            try {
              return step.apply();
            } catch (error) {
              // Yjs can publish its update even when the editor's flush
              // throws. Keep ownership until the row it published settles.
              outcome.failure = { error };
              return false;
            }
          },
        }));
      } catch (error) {
        await reservation?.endHold?.();
        throw error;
      }
      const changed = step.targets.filter(
        (target) => !targetIncarnationMatches(step.doc, target)
      );
      if (committed !== null && reservation === null) {
        // A bridge tab that cannot write protected records still must not
        // release its coordination lock while the old incarnation is durable.
        await committed;
      }
      return { committed, reservation, changed, failure: outcome.failure };
    });
    const { committed, reservation, changed, failure } = result;
    if (reservation !== null) {
      await settleRemoval(reservation, committed, changed);
    }
    if (failure !== undefined) {
      throw failure.error;
    }
  };

  const reserveNodeDeletion = async (
    canvasId: string,
    nodeIds: readonly string[]
  ): Promise<() => Promise<void>> => {
    if ((await queue.idle()).failed) {
      throw new Error("The last canvas change is still unsaved");
    }
    const docId = canvasDocId(canvasId);
    const done = Promise.withResolvers<void>();
    const prepared = Promise.withResolvers<() => Promise<void>>();
    const guarded = locked(async () => {
      const state = await inspect(canvasId, nodeIds);
      if (state.blocked) {
        throw new Error(GENERATION_ACTIVE);
      }
      const doc = live.get(docId);
      if (
        state.deleted ||
        doc === null ||
        !state.allTargetsCommitted ||
        state.targets.length !== new Set(nodeIds).size ||
        !state.targets.every((target) => targetIncarnationMatches(doc, target))
      ) {
        throw new Error("The canvas changed before the nodes could be deleted");
      }
      assertWritable();
      const capture = live.captureNodeRemovalRows(docId, state.targets);
      let reservation: ActiveReservation | null = null;
      try {
        if (state.world !== undefined && enabled(state.world)) {
          reservation = await addReservation(
            state.world,
            canvasId,
            "delete",
            state.targets
          );
        }
        assertWritable();
        if (
          live.get(docId) !== doc ||
          !state.targets.every((target) =>
            targetIncarnationMatches(doc, target)
          )
        ) {
          throw new Error(
            "The canvas changed before the nodes could be deleted"
          );
        }
      } catch (error) {
        capture();
        if (reservation !== null) {
          await cancelReservation(reservation);
        }
        throw error;
      }
      if (reservation === null) {
        prepared.resolve(() => {
          done.resolve();
          return guarded;
        });
        await done.promise;
        await capture();
      } else {
        const exact = reservation;
        prepared.resolve(async () => {
          const committed = capture();
          const changed = state.targets.filter(
            (target) => !targetIncarnationMatches(doc, target)
          );
          await settleRemoval(exact, committed, changed);
        });
      }
    });
    guarded.catch(prepared.reject);
    return await prepared.promise;
  };

  const findRemoteUndo = async (canvasId: string, storeId: string) => {
    const meta = db.transaction(SYNC_META_STORE).objectStore(SYNC_META_STORE);
    const [world, actualStore]: unknown[] = await Promise.all([
      promisifyRequest(meta.get(SYNC_META_WORLD_KEY)),
      promisifyRequest(meta.get(SYNC_META_STORE_ID_KEY)),
    ]);
    if (typeof world !== "string" || actualStore !== storeId) {
      throw new SyncRemoteError("conflict", "This Muse store changed", null, {
        code: "store_changed",
      });
    }
    const database = await openProtectedGenerationDatabaseToLook(openOptions);
    if (database === null) {
      return null;
    }
    try {
      const reservations = await protectedGenerationStore(
        database.db.transaction("targetReservations"),
        "targetReservations",
        { personId, world }
      ).getAll();
      return (
        reservations.find(
          (record) =>
            record.canvasId === canvasId &&
            record.remoteUndo?.storeId === storeId
        ) ?? null
      );
    } finally {
      database.close();
    }
  };

  const reserveRemoteNodeRemoval = async (
    canvasId: string,
    exact: readonly ExactGenerationTarget[],
    operation: NonNullable<ProtectedGenerationTargetReservation["remoteUndo"]>
  ): Promise<() => Promise<void>> => {
    if ((await queue.idle()).failed) {
      throw new Error("The last canvas change is still unsaved");
    }
    return await locked(async () => {
      if ((await findRemoteUndo(canvasId, operation.storeId)) !== null) {
        throw new SyncRemoteError(
          "conflict",
          "Another Undo needs confirmation",
          null,
          {
            code: "undo_pending",
          }
        );
      }
      const state = await inspect(
        canvasId,
        exact.map(({ nodeId }) => nodeId),
        undefined,
        exact
      );
      if (state.blocked) {
        throw new SyncRemoteError("conflict", GENERATION_ACTIVE, null, {
          code: "runs_in_progress",
        });
      }
      const doc = live.get(canvasDocId(canvasId));
      if (
        state.deleted ||
        !state.allTargetsCommitted ||
        state.targets.length !== exact.length ||
        (doc !== null &&
          !exact.every((target) => targetIncarnationMatches(doc, target)))
      ) {
        throw new SyncRemoteError(
          "conflict",
          "One or more cards changed before Undo",
          null,
          {
            code: "target_changed",
          }
        );
      }
      assertWritable();
      if (state.world === undefined || !enabled(state.world)) {
        throw new Error("Protected generation coordination is unavailable");
      }
      const reservation = await addReservation(
        state.world,
        canvasId,
        "restore",
        exact,
        operation
      );
      if (!mayWrite()) {
        await cancelReservation(reservation);
        assertWritable();
      }
      return settleRemoteReservation(reservation);
    });
  };

  /** Claims an unresolved reservation after a tab closed, without changing its targets. */
  const resumeRemoteNodeRemoval = (canvasId: string, storeId: string) =>
    locked(async () => {
      const record = await findRemoteUndo(canvasId, storeId);
      if (record?.remoteUndo === undefined || locks === null) {
        return null;
      }
      const endHold = await holdLocalGenerationReservation(
        locks,
        personId,
        record.reservationId
      ).catch(() => null);
      if (endHold === null) {
        return null;
      }
      return {
        changeId: record.remoteUndo.changeId,
        removing: record.targets,
        release: settleRemoteReservation({ record, endHold }),
      };
    });

  const restore: ProtectVersionRestore = async ({ canvasId }, session) => {
    if ((await queue.idle()).failed) {
      throw new Error("The last canvas change is still unsaved");
    }
    const active = await locked(async () => {
      const state = await inspect(canvasId);
      if (state.blocked) {
        throw new SyncRemoteError("conflict", GENERATION_ACTIVE, null, {
          code: "runs_in_progress",
        });
      }
      if (state.deleted) {
        throw new SyncRemoteError("conflict", "This canvas was deleted", null, {
          code: "deleted",
        });
      }
      assertWritable();
      session.signal.throwIfAborted();
      if (!enabled(session.world)) {
        if (state.protectionPresent) {
          throw new Error("Protected generation coordination is unavailable");
        }
        return null;
      }
      if (state.world !== session.world) {
        throw new Error("The canvas's generation world changed before Restore");
      }
      return await addReservation(
        session.world,
        canvasId,
        "restore",
        state.targets
      );
    });
    if (active === null) {
      return null;
    }
    const { record } = active;
    return async (outcome) => {
      // A lost HTTP reply has no operation ID the existing protocol can read
      // back. Only authoritative deletion proves it can no longer affect
      // any target on this canvas, including nodes added after the snapshot.
      if (
        outcome === "uncertain" &&
        (await client.serverCopy(canvasDocId(canvasId), session.signal)) !==
          "deleted"
      ) {
        return;
      }
      await locked(async () => {
        const state = await inspect(canvasId, undefined, record);
        if (
          outcome === "uncertain"
            ? state.deleted
            : state.deleted || !state.blocked
        ) {
          await release(record);
        }
      });
    };
  };

  return {
    hasPending: (canvasId: string, nodeIds?: readonly string[]) =>
      locked(() => hasPending(canvasId, nodeIds)),
    history,
    reserveNodeDeletion,
    reserveRemoteNodeRemoval,
    resumeRemoteNodeRemoval,
    restore,
    run: async <T>(
      canvasId: string,
      nodeIds: readonly string[] | undefined,
      conflict: () => T | Promise<T>,
      work: () => Promise<T>
    ): Promise<T> =>
      await locked(async () => {
        if (await hasPending(canvasId, nodeIds)) {
          return await conflict();
        }
        assertWritable();
        return await work();
      }),
  };
}
