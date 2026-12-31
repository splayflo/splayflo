import { keys } from "idb-keyval";
import { readUploadQueueEntry } from "./readUploadQueueEntry";
import type { MediaStores, UploadQueueEntry } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * Up to `limit` of one person's entries that are due (`retryAt <= now`), not
 * parked and not in `skip` (the keys this pass has handled), in key order.
 * Entries are read one at a time, as the cleanup pass reads: no step holds
 * the whole queue at once.
 */
export async function readDueUploads(input: {
  stores: MediaStores;
  personId: string;
  now: number;
  skip: ReadonlySet<string>;
  limit: number;
}): Promise<UploadQueueEntry[]> {
  const prefix = uploadQueueKey(input.personId, "");
  const due: UploadQueueEntry[] = [];
  for (const key of await keys(input.stores.uploads)) {
    if (
      typeof key !== "string" ||
      !key.startsWith(prefix) ||
      input.skip.has(key)
    ) {
      continue;
    }
    const entry = await readUploadQueueEntry(input.stores, key);
    if (
      entry === undefined ||
      entry.personId !== input.personId ||
      entry.parked ||
      entry.retryAt > input.now
    ) {
      continue;
    }
    due.push(entry);
    if (due.length === input.limit) {
      break;
    }
  }
  return due;
}
