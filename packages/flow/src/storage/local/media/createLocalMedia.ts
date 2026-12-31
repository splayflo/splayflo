import { del, set } from "idb-keyval";
import { sha256Blob } from "@/assets/sha256Blob";
import { MEDIA_LOCK } from "@/storage/constants";
import { NotCanvasWriterError } from "@/storage/errors";
import { collectLocalMediaGarbage } from "@/storage/local/mediaCleanup/collectLocalMediaGarbage";
import { withWebLock } from "@/storage/local/withWebLock";
import type {
  CollectGarbageOptions,
  FlowStorage,
  LockManagerLike,
  MediaRemote,
  StorageTimers,
} from "@/storage/types";
import { createMediaDownloads } from "./createMediaDownloads";
import { createUploadSchedule } from "./createUploadSchedule";
import { getAsset } from "./getAsset";
import { isMediaHash } from "./isMediaHash";
import { queueUpload } from "./queueUpload";
import { runUploadPass } from "./runUploadPass";
import type { MediaStores } from "./types";

/**
 * The local kind's media: blobs in IndexedDB, keyed by their SHA-256. `put`
 * hashes once, then under the media lock stores the blob when no readable
 * blob has that hash, and clears its cleanup mark: a blob stored again is
 * wanted again. With a remote, the same section first queues the file for
 * upload, for the person signed in now, unless it is `deviceOnly`, and a
 * local miss in `get` downloads the file from the server.
 * `collectGarbage` runs the daily cleanup pass (`storage/local/mediaCleanup/`).
 * Every read and write goes to `stores`, one storage's own (`createMediaStores`).
 */
export function createLocalMedia({
  stores,
  localStorage,
  locks,
  now,
  mediaRemote,
  onRefused,
  localOnly,
  isOnline = () => navigator.onLine,
  // Wrapped: a browser's setTimeout called as a method of another object
  // throws "Illegal invocation".
  timers = {
    start: (run, ms) => {
      const handle = setTimeout(run, ms);
      return () => clearTimeout(handle);
    },
  },
}: {
  stores: MediaStores;
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  mediaRemote?: MediaRemote;
  onRefused?: (personId: string, hash: string) => void;
  localOnly?: boolean;
  isOnline?: () => boolean;
  timers?: StorageTimers;
}): FlowStorage["media"] {
  if (localOnly) {
    return {
      get: async (hash) => {
        try {
          return await getAsset(stores, hash);
        } catch (error) {
          if (error instanceof DOMException && error.name === "NotFoundError") {
            return undefined;
          }
          throw error;
        }
      },
      put: async () => {
        throw new NotCanvasWriterError("Cannot store media in a saved copy");
      },
      collectGarbage: async () => ({ ran: false, reason: "stopped" }),
      sendQueued: async () => ({ ran: false, reason: "offline" }),
    };
  }
  const remote = mediaRemote;
  const schedule =
    remote === undefined
      ? null
      : createUploadSchedule({
          timers,
          now,
          runPass: () =>
            runUploadPass({ stores, remote, locks, now, isOnline, onRefused }),
        });

  const downloads =
    remote === undefined
      ? null
      : createMediaDownloads({ stores, remote, locks });

  return {
    get: async (hash) => {
      const local = await getAsset(stores, hash);
      if (
        local !== undefined ||
        downloads === null ||
        !isMediaHash(hash) ||
        remote?.personId() === null
      ) {
        return local;
      }
      return await downloads.fetch(hash);
    },
    put: async (blob, options) => {
      const hash = await sha256Blob(blob);
      const personId =
        mediaRemote === undefined || options?.deviceOnly === true
          ? null
          : mediaRemote.personId();
      let queued = false;
      await withWebLock(locks, MEDIA_LOCK, async () => {
        // The entry first, in the blob's own section: the uploader looks for
        // the blob under this lock, so it never sees an entry whose blob is
        // still on its way. IndexedDB is read directly, never through `get`.
        if (personId !== null) {
          queued = await queueUpload({ stores, personId, hash, now: now() });
        }
        if ((await getAsset(stores, hash)) === undefined) {
          await set(hash, blob, stores.assets);
        }
        await del(hash, stores.marks);
      });
      if (queued) {
        schedule?.notePut();
      }
      return hash;
    },
    collectGarbage: (options?: CollectGarbageOptions) =>
      collectLocalMediaGarbage({ stores, localStorage, locks, now, options }),
    sendQueued: async (options) =>
      schedule === null
        ? { ran: false, reason: "no-remote" }
        : await schedule.sendQueued(options),
  };
}
