import { values } from "idb-keyval";
import { isUploadQueueEntry } from "./isUploadQueueEntry";
import type { MediaStores } from "./types";

/**
 * The file of every upload-queue entry, every person's, due or not, failing
 * or parked, each once: the queue's hashes, which the synced kind's cleanup
 * pass keeps (sync spec §11). Junk under a queue key names no file: no pass
 * can send it.
 */
export async function listQueuedUploadHashes(
  stores: MediaStores
): Promise<Set<string>> {
  const hashes = new Set<string>();
  for (const value of await values<unknown>(stores.uploads)) {
    if (isUploadQueueEntry(value)) {
      hashes.add(value.hash);
    }
  }
  return hashes;
}
