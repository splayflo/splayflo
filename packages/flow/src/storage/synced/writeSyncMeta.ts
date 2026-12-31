import { promisifyRequest } from "idb-keyval";
import {
  SYNC_META_CURSOR_KEY,
  SYNC_META_LIST_KNOWN_KEY,
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_META_WORLD_KEY,
} from "./constants";
import type { SyncMeta } from "./types";

async function writeValue(
  store: IDBObjectStore,
  key: string,
  value: string | number | boolean | null | undefined
): Promise<void> {
  if (value === undefined) {
    return;
  }
  if (value === null) {
    await promisifyRequest(store.delete(key));
    return;
  }
  await promisifyRequest(store.put(value, key));
}

/**
 * Writes the keys `patch` names, in the caller's readwrite transaction over
 * `meta` (sync spec §6), and leaves every other key as it is. `null` for the
 * world or `storeId` removes the key, which reads as unset.
 */
export async function writeSyncMeta(
  tx: IDBTransaction,
  patch: Partial<SyncMeta>
): Promise<void> {
  const store = tx.objectStore(SYNC_META_STORE);
  await writeValue(store, SYNC_META_WORLD_KEY, patch.world);
  await writeValue(store, SYNC_META_STORE_ID_KEY, patch.storeId);
  await writeValue(store, SYNC_META_CURSOR_KEY, patch.cursor);
  await writeValue(store, SYNC_META_LIST_KNOWN_KEY, patch.listKnown);
}
