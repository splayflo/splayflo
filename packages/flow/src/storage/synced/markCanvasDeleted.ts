import { promisifyRequest } from "idb-keyval";
import { SYNC_DELETED_STORE } from "./constants";

/**
 * Records that this device removed the canvas, or learned the server deleted
 * it, at `at`, in the caller's readwrite transaction over `deleted` (sync
 * spec §6). A canvas already there stays deleted, with the later time.
 */
export async function markCanvasDeleted(
  tx: IDBTransaction,
  canvasId: string,
  at: number
): Promise<void> {
  await promisifyRequest(tx.objectStore(SYNC_DELETED_STORE).put(at, canvasId));
}
