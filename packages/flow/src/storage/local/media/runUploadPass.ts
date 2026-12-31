import { MEDIA_UPLOAD_LOCK } from "@/storage/constants";
import type {
  LockManagerLike,
  MediaRemote,
  UploadPassResult,
} from "@/storage/types";
import { sendQueuedUploads } from "./sendQueuedUploads";
import type { MediaStores } from "./types";

/**
 * One upload pass, for the person signed in when it starts, under
 * `flow:media-upload` asked with `ifAvailable`, so two tabs never run one at
 * once. Without Web Locks, or when the request is refused, it runs without
 * the lock: the server keeps one copy of what two tabs both send. Never
 * rejects.
 */
export async function runUploadPass(input: {
  stores: MediaStores;
  remote: MediaRemote;
  locks: LockManagerLike | null;
  now: () => number;
  isOnline: () => boolean;
  onRefused?: (personId: string, hash: string) => void;
}): Promise<UploadPassResult> {
  const { locks } = input;
  const personId = input.remote.personId();
  if (personId === null) {
    return { ran: false, reason: "signed-out" };
  }
  if (!input.isOnline()) {
    return { ran: false, reason: "offline" };
  }
  const send = () => sendQueuedUploads({ ...input, personId });
  if (locks === null) {
    return await send();
  }

  let started = false;
  let result: UploadPassResult = { ran: false, reason: "running-elsewhere" };
  try {
    await locks.request(
      MEDIA_UPLOAD_LOCK,
      { ifAvailable: true },
      async (lock) => {
        if (lock === null) {
          return;
        }
        started = true;
        result = await send();
      }
    );
    return result;
  } catch (error) {
    if (started) {
      // The pass ran; only letting go of the lock failed.
      return result;
    }
    console.warn(
      "flow: the media upload lock was refused; uploading without it",
      error
    );
    return await send();
  }
}
