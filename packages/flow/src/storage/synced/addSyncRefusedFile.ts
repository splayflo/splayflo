import { promisifyRequest } from "idb-keyval";
import { SYNC_META_REFUSED_FILES_KEY, SYNC_META_STORE } from "./constants";
import { readSyncRefusedFiles } from "./readSyncRefusedFiles";

/**
 * Adds a hash the media route refused to the person's `meta.refusedFiles`
 * (sync spec §6; §11: the synced kind's `onRefused`), once, after the ones
 * before it, in a transaction of its own over `meta`; resolves once it has
 * committed. Two at once are serialized by IndexedDB, so both land. A stored
 * value that is not a list of hashes reads as none (logged), so the list
 * written holds this hash alone.
 */
export async function addSyncRefusedFile(
  db: IDBDatabase,
  hash: string
): Promise<void> {
  const tx = db.transaction(SYNC_META_STORE, "readwrite");
  const refused = await readSyncRefusedFiles(tx);
  if (!refused.includes(hash)) {
    tx.objectStore(SYNC_META_STORE).put(
      [...refused, hash],
      SYNC_META_REFUSED_FILES_KEY
    );
  }
  await promisifyRequest(tx);
}
