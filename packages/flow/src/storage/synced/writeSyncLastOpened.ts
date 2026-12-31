import { promisifyRequest } from "idb-keyval";
import { SYNC_META_LAST_OPENED_KEY, SYNC_META_STORE } from "./constants";

/**
 * Records the canvas the person last opened on this device in the person's
 * `meta` (sync spec §6, §7 `setLastOpened`), in a transaction of its own over
 * `meta` only; resolves once it has committed.
 */
export async function writeSyncLastOpened(
  db: IDBDatabase,
  canvasId: string
): Promise<void> {
  const tx = db.transaction(SYNC_META_STORE, "readwrite");
  tx.objectStore(SYNC_META_STORE).put(canvasId, SYNC_META_LAST_OPENED_KEY);
  await promisifyRequest(tx);
}
