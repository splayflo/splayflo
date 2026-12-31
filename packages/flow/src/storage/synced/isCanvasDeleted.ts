import { promisifyRequest } from "idb-keyval";
import { SYNC_DELETED_STORE } from "./constants";

/**
 * Whether the `deleted` store (sync spec §6) holds the canvas, read through
 * the caller's transaction over `deleted`. The entry's presence is the
 * answer; its value is only the time.
 */
export async function isCanvasDeleted(
  tx: IDBTransaction,
  canvasId: string
): Promise<boolean> {
  const count = await promisifyRequest(
    tx.objectStore(SYNC_DELETED_STORE).count(canvasId)
  );
  return count > 0;
}
