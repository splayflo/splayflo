import { promisifyRequest } from "idb-keyval";
import { SYNC_META_COPIES_OWED_KEY, SYNC_META_STORE } from "./constants";

/**
 * Writes the copies this device owes the server (`meta.copiesOwed`, versions
 * spec §2) in the caller's readwrite transaction over `meta`, as a record of
 * canvas id → document ids; an empty map deletes the key, which reads as
 * none.
 */
export async function writeCopiesOwed(
  tx: IDBTransaction,
  owed: ReadonlyMap<string, readonly string[]>
): Promise<void> {
  const store = tx.objectStore(SYNC_META_STORE);
  if (owed.size === 0) {
    await promisifyRequest(store.delete(SYNC_META_COPIES_OWED_KEY));
    return;
  }
  const record: Record<string, string[]> = {};
  for (const [canvasId, docIds] of owed) {
    record[canvasId] = [...docIds];
  }
  await promisifyRequest(store.put(record, SYNC_META_COPIES_OWED_KEY));
}
