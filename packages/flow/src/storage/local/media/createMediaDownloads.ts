import { del, set } from "idb-keyval";
import { MEDIA_LOCK } from "@/storage/constants";
import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike, MediaRemote } from "@/storage/types";
import { MEDIA_DOWNLOAD_CONCURRENCY } from "./constants";
import { getAsset } from "./getAsset";
import type { MediaDownloads, MediaStores } from "./types";

/**
 * Fetches files this browser lacks from the server, at most
 * `MEDIA_DOWNLOAD_CONCURRENCY` at once; two reads of one hash share one
 * download. A downloaded blob is stored under `flow:media` if still absent,
 * and its cleanup mark cleared, with no queue entry: the server has it. A
 * blob that cannot be stored is still returned, logged.
 */
export function createMediaDownloads(input: {
  stores: MediaStores;
  remote: MediaRemote;
  locks: LockManagerLike | null;
}): MediaDownloads {
  const inFlight = new Map<string, Promise<Blob | undefined>>();
  const waiting: (() => void)[] = [];
  let active = 0;

  const takeSlot = async (): Promise<void> => {
    if (active < MEDIA_DOWNLOAD_CONCURRENCY) {
      active += 1;
      return;
    }
    // A finished download hands its slot straight to the next in line.
    await new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  };

  const releaseSlot = (): void => {
    const next = waiting.shift();
    if (next === undefined) {
      active -= 1;
      return;
    }
    next();
  };

  const download = async (hash: string): Promise<Blob | undefined> => {
    await takeSlot();
    try {
      const blob = await input.remote.download(
        hash,
        new AbortController().signal
      );
      if (blob === undefined) {
        return;
      }
      try {
        await withWebLock(input.locks, MEDIA_LOCK, async () => {
          if ((await getAsset(input.stores, hash)) === undefined) {
            await set(hash, blob, input.stores.assets);
          }
          await del(hash, input.stores.marks);
        });
      } catch (error) {
        // The bytes are here and checked; a full or broken IndexedDB must not
        // turn them into a failed read that downloads them again.
        console.warn(
          `flow: ${hash} was downloaded but could not be stored on this device`,
          error
        );
      }
      return blob;
    } finally {
      releaseSlot();
    }
  };

  return {
    fetch: (hash) => {
      const running = inFlight.get(hash);
      if (running !== undefined) {
        return running;
      }
      const started = download(hash).finally(() => {
        inFlight.delete(hash);
      });
      inFlight.set(hash, started);
      return started;
    },
  };
}
