import { keys } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import { MEDIA_UPLOAD_ENTRY_RETRY_MAX_MS } from "./constants";
import { readUploadQueueEntry } from "./readUploadQueueEntry";
import { settleUploads } from "./settleUploads";
import type { MediaStores } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * The earliest `retryAt` among one person's entries that are not parked, or
 * null when there are none. Parked entries and other people's never count,
 * so a queue holding only those leaves the schedule no timer. A `retryAt`
 * further ahead than the longest wait an entry can be given, left by a clock
 * that ran ahead, is written back as now plus that wait, as the cleanup pass
 * writes back a mark in the future.
 */
export async function readNextRetryAt(input: {
  stores: MediaStores;
  personId: string;
  locks: LockManagerLike | null;
  now: () => number;
}): Promise<number | null> {
  const prefix = uploadQueueKey(input.personId, "");
  let next: number | null = null;
  for (const key of await keys(input.stores.uploads)) {
    if (typeof key !== "string" || !key.startsWith(prefix)) {
      continue;
    }
    const entry = await readUploadQueueEntry(input.stores, key);
    if (
      entry === undefined ||
      entry.personId !== input.personId ||
      entry.parked
    ) {
      continue;
    }
    const latest = input.now() + MEDIA_UPLOAD_ENTRY_RETRY_MAX_MS;
    let retryAt = entry.retryAt;
    if (retryAt > latest) {
      await settleUploads({
        stores: input.stores,
        locks: input.locks,
        settlements: [{ entry, change: { retryAt: latest } }],
      });
      retryAt = latest;
    }
    next = next === null ? retryAt : Math.min(next, retryAt);
  }
  return next;
}
