import { isMediaRemoteError } from "@/storage/isMediaRemoteError";
import type { LockManagerLike, MediaRemote } from "@/storage/types";
import { MEDIA_UPLOAD_MAX_FAILURES } from "./constants";
import { entryRetryWait } from "./entryRetryWait";
import { settleUploads } from "./settleUploads";
import { takeQueuedBlob } from "./takeQueuedBlob";
import type { MediaStores, UploadQueueEntry } from "./types";

/** How one file's turn in a pass ended; `stop` ends the pass. */
export type UploadStep =
  | "sent"
  | "refused"
  | "gone"
  | "kept"
  | "failed"
  | "parked"
  | "stop";

/**
 * Sends one queued file the server lacks: its blob is read under
 * `flow:media`, the upload runs outside the lock, and the entry is dropped
 * after `stored` or `refused`; a refused file, and one too large for the
 * server, is then reported to `onRefused` (sync spec §11). A `failed` rejection keeps the entry with one
 * more failure and a later `retryAt`, or parks it at the eighth. A
 * `signed-out` or `server-full` rejection leaves the entry as it was, since
 * it says nothing about this file, and ends the pass; any other error
 * propagates, and the pass ends there too.
 */
export async function uploadQueuedFile(input: {
  stores: MediaStores;
  entry: UploadQueueEntry;
  remote: MediaRemote;
  locks: LockManagerLike | null;
  now: () => number;
  signal: AbortSignal;
  onRefused?: (personId: string, hash: string) => void;
}): Promise<UploadStep> {
  const { stores, entry, locks } = input;
  const taken = await takeQueuedBlob(input);
  if (taken.kind === "too-large") {
    input.onRefused?.(entry.personId, entry.hash);
    return "refused";
  }
  if (taken.kind !== "blob") {
    return taken.kind;
  }
  let outcome: "stored" | "refused";
  try {
    outcome = await input.remote.upload(entry.hash, taken.blob, input.signal);
  } catch (error) {
    if (!isMediaRemoteError(error)) {
      throw error;
    }
    if (error.kind !== "failed") {
      console.warn(
        `flow: the upload of ${entry.hash} ended the pass (${error.kind}); a later pass sends it`,
        error
      );
      return "stop";
    }
    const failures = entry.failures + 1;
    if (failures >= MEDIA_UPLOAD_MAX_FAILURES) {
      const parked = await settleUploads({
        stores,
        locks,
        settlements: [{ entry, change: { failures, parked: true } }],
      });
      if (parked === 0) {
        // A put of the same bytes replaced the entry meanwhile: it stands.
        return "failed";
      }
      console.warn(
        `flow: ${entry.hash} failed to upload ${failures} times; it stays on this device and is not tried again`,
        error
      );
      return "parked";
    }
    await settleUploads({
      stores,
      locks,
      settlements: [
        {
          entry,
          change: { failures, retryAt: input.now() + entryRetryWait(failures) },
        },
      ],
    });
    return "failed";
  }
  await settleUploads({
    stores,
    locks,
    settlements: [{ entry, change: "drop" }],
  });
  if (outcome === "refused") {
    console.warn(
      `flow: the server refused ${entry.hash}; it stays on this device`
    );
    input.onRefused?.(entry.personId, entry.hash);
    return "refused";
  }
  return "sent";
}
