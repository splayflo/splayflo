import { del, set } from "idb-keyval";
import { MEDIA_LOCK } from "@/storage/constants";
import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike } from "@/storage/types";
import { readUploadQueueEntry } from "./readUploadQueueEntry";
import type { MediaStores, UploadQueueEntry } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/** What a pass does to an entry it read: drop it, or write some fields. */
export type UploadSettlement = {
  entry: UploadQueueEntry;
  change:
    | "drop"
    | Partial<Pick<UploadQueueEntry, "failures" | "retryAt" | "parked">>;
};

/**
 * Applies a pass's drops and writes in one `flow:media` section. Each entry
 * is read again first, and changed only if its `entryId` is still the one the
 * pass read: a `put` of the same bytes meanwhile wrote a newer entry, which
 * stands as it is. Answers how many were applied.
 */
export async function settleUploads(input: {
  stores: MediaStores;
  locks: LockManagerLike | null;
  settlements: readonly UploadSettlement[];
}): Promise<number> {
  if (input.settlements.length === 0) {
    return 0;
  }
  return await withWebLock(input.locks, MEDIA_LOCK, async () => {
    let applied = 0;
    for (const { entry, change } of input.settlements) {
      const key = uploadQueueKey(entry.personId, entry.hash);
      const current = await readUploadQueueEntry(input.stores, key);
      if (current?.entryId !== entry.entryId) {
        continue;
      }
      if (change === "drop") {
        await del(key, input.stores.uploads);
      } else {
        await set(key, { ...current, ...change }, input.stores.uploads);
      }
      applied += 1;
    }
    return applied;
  });
}
