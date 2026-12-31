import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { del, set } from "idb-keyval";
import { MEDIA_LOCK } from "@/storage/constants";
import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike } from "@/storage/types";
import { MEDIA_UPLOAD_GONE_GRACE_MS } from "./constants";
import { getAsset } from "./getAsset";
import { readUploadQueueEntry } from "./readUploadQueueEntry";
import type { MediaStores, UploadQueueEntry } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * - `blob`: send it;
 * - `gone`: the blob is not stored (the cleanup deleted it as unused, or a
 *   crash left the entry alone), and the entry was dropped;
 * - `too-large`: bigger than the server keeps; the entry was dropped;
 * - `kept`: leave it for a later pass (a `put` replaced the entry, or,
 *   without Web Locks, its blob may still be on its way).
 */
export type QueuedBlob =
  | { kind: "blob"; blob: Blob }
  | { kind: "gone" }
  | { kind: "too-large" }
  | { kind: "kept" };

/**
 * Reads an entry's blob under `flow:media`, the lock `put` writes its entry
 * and blob under, and drops the entry in the same section when the blob is
 * gone or too large. Without Web Locks a missing blob is trusted to be gone
 * only once the entry is `MEDIA_UPLOAD_GONE_GRACE_MS` old; a younger entry is
 * kept and next looked at when the grace ends.
 */
export async function takeQueuedBlob(input: {
  stores: MediaStores;
  entry: UploadQueueEntry;
  locks: LockManagerLike | null;
  now: () => number;
}): Promise<QueuedBlob> {
  const { stores, entry, locks } = input;
  return await withWebLock(locks, MEDIA_LOCK, async (): Promise<QueuedBlob> => {
    const key = uploadQueueKey(entry.personId, entry.hash);
    const current = await readUploadQueueEntry(stores, key);
    if (current?.entryId !== entry.entryId) {
      return { kind: "kept" };
    }
    const blob = await getAsset(stores, entry.hash);
    if (blob === undefined) {
      const graceEnds = current.queuedAt + MEDIA_UPLOAD_GONE_GRACE_MS;
      if (locks === null && input.now() < graceEnds) {
        await set(key, { ...current, retryAt: graceEnds }, stores.uploads);
        return { kind: "kept" };
      }
      await del(key, stores.uploads);
      return { kind: "gone" };
    }
    if (blob.size > MAX_STORED_MEDIA_BYTES) {
      console.warn(
        `flow: ${entry.hash} is larger than the server keeps; it stays on this device`
      );
      await del(key, stores.uploads);
      return { kind: "too-large" };
    }
    return { kind: "blob", blob };
  });
}
