import { keys } from "idb-keyval";
import { readUploadQueueEntry } from "./readUploadQueueEntry";
import type { MediaStores } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * How many of one person's files wait in the upload queue, each file once,
 * whether due, failing or parked (sync spec §7, `pendingFor`: "queue
 * entries (parked included, each file once)"). Junk under the person's
 * prefix, which no pass can send, is not counted. Entries are read one at a
 * time, as the upload pass reads them.
 */
export async function countQueuedUploads(
  stores: MediaStores,
  personId: string
): Promise<number> {
  const prefix = uploadQueueKey(personId, "");
  const hashes = new Set<string>();
  for (const key of await keys(stores.uploads)) {
    if (typeof key !== "string" || !key.startsWith(prefix)) {
      continue;
    }
    const entry = await readUploadQueueEntry(stores, key);
    if (entry !== undefined && entry.personId === personId) {
      hashes.add(entry.hash);
    }
  }
  return hashes.size;
}
