import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  canvasDocId,
  readNodeIncarnation,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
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
import { localGenerationReservationLockName } from "./localGenerationReservationLock";
import {
  inProtectedGenerationTransaction,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type { ProtectedGenerationTargetReservation } from "./protectedGenerationTypes";
import { syncDatabaseName } from "./syncDatabaseName";
import { withWebLockIfFree } from "./withWebLockIfFree";

async function hasDurableCanvasState(
  db: IDBDatabase,
  reservation: ProtectedGenerationTargetReservation
): Promise<boolean> {
  if (db.name !== syncDatabaseName(reservation.personId)) {
    return false;
  }
  const { canvasId, world, targets } = reservation;
  const tx = db.transaction([
    SYNC_META_STORE,
    SYNC_DELETED_STORE,
    SYNC_ROWS_STORE,
  ]);
  const actualWorld: unknown = await promisifyRequest(
    tx.objectStore(SYNC_META_STORE).get(SYNC_META_WORLD_KEY)
  );
  if (actualWorld !== world) {
    return false;
  }
  if (await isCanvasDeleted(tx, canvasId)) {
    return true;
  }
  const { doc, rowKeys } = await loadDocFromRows(tx, canvasDocId(canvasId), {
    held: true,
  });
  try {
    if (doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) === true) {
      return true;
    }
    if (
      rowKeys.length === 0 ||
      targets.length === 0 ||
      doc.store.pendingStructs !== null ||
      doc.store.pendingDs !== null
    ) {
      return false;
    }
    const nodes = doc.getMap(CANVAS_NODES);
    const vector = Y.decodeStateVector(Y.encodeStateVector(doc));
    // The crashed tab cannot queue another write. This fresh read waits on
    // its already-started row transaction, so intact incarnations survived
    // the edit and absent/replaced incarnations cannot accept a stale Run.
    return targets.every(
      ({ nodeId, incarnation }) =>
        (vector.get(incarnation.client) ?? 0) > incarnation.clock &&
        (!nodes.has(nodeId) || readNodeIncarnation(nodes.get(nodeId)) !== null)
    );
  } finally {
    doc.destroy();
  }
}

/** Call under the person generation lock. Probes never wait on a live edit. */
export async function reconcileLocalGenerationReservations({
  syncDb,
  protectedDb,
  locks,
  personId,
  world,
  canvasId,
}: {
  syncDb: IDBDatabase;
  protectedDb: IDBDatabase;
  locks: LockManagerLike | null;
  personId: string;
  world?: string;
  canvasId?: string;
}): Promise<ProtectedGenerationTargetReservation[]> {
  const store = "targetReservations";
  const scope = { personId, world };
  const reservations = await protectedGenerationStore(
    protectedDb.transaction(store),
    store,
    scope
  ).getAll();
  if (locks === null) {
    return reservations;
  }
  const retained: ProtectedGenerationTargetReservation[] = [];
  const actualStore: unknown = reservations.some(
    ({ remoteUndo }) => remoteUndo !== undefined
  )
    ? await promisifyRequest(
        syncDb
          .transaction(SYNC_META_STORE)
          .objectStore(SYNC_META_STORE)
          .get(SYNC_META_STORE_ID_KEY)
      )
    : undefined;
  for (const reservation of reservations) {
    const remote = reservation.remoteUndo;
    const retired =
      remote !== undefined &&
      typeof actualStore === "string" &&
      actualStore !== remote.storeId;
    if (
      (reservation.kind === "restore" && remote === undefined) ||
      reservation.liveness !== true ||
      (canvasId !== undefined && reservation.canvasId !== canvasId) ||
      (remote !== undefined && !retired)
    ) {
      retained.push(reservation);
      continue;
    }
    const ownerless = await withWebLockIfFree(
      locks,
      localGenerationReservationLockName(personId, reservation.reservationId),
      async () => {
        if (
          !(
            retired ||
            (await hasDurableCanvasState(syncDb, reservation).catch(
              () => false
            ))
          )
        ) {
          return false;
        }
        await inProtectedGenerationTransaction(protectedDb, [store], (tx) =>
          protectedGenerationStore(tx, store, reservation).delete([
            reservation.world,
            reservation.reservationId,
          ])
        );
        return true;
      }
    );
    if (!(retired || (ownerless.ran && ownerless.value))) {
      retained.push(reservation);
    }
  }
  return retained;
}
