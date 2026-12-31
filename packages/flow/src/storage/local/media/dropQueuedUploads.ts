import { delMany, keys } from "idb-keyval";
import { MEDIA_LOCK } from "@/storage/constants";
import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike } from "@/storage/types";
import type { MediaStores } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * Drops every upload-queue entry under one person's key (`<personId>|…`),
 * due or not, failing, parked, or junk no pass can send (sync spec §7,
 * `forget`: their "queue entries"); no one else's. It runs in one
 * `flow:media` section, as a `put` and a pass's settlements write the queue,
 * so an entry written just before is dropped with the rest.
 */
export async function dropQueuedUploads(input: {
  stores: MediaStores;
  locks: LockManagerLike | null;
  personId: string;
}): Promise<void> {
  const prefix = uploadQueueKey(input.personId, "");
  await withWebLock(input.locks, MEDIA_LOCK, async () => {
    const theirs = (await keys(input.stores.uploads)).filter(
      (key) => typeof key === "string" && key.startsWith(prefix)
    );
    await delMany(theirs, input.stores.uploads);
  });
}
