import { set } from "idb-keyval";
import { MEDIA_UPLOAD_AFTER_PUT_MS } from "./constants";
import type { MediaStores, UploadQueueEntry } from "./types";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * Writes a fresh queue entry for one person's file, replacing any entry for
 * that key: a `put` of parked bytes unparks them. A failed write is logged
 * and answers false; it never fails the `put`, whose blob is still stored.
 */
export async function queueUpload(input: {
  stores: MediaStores;
  personId: string;
  hash: string;
  now: number;
}): Promise<boolean> {
  const entry: UploadQueueEntry = {
    entryId: crypto.randomUUID(),
    personId: input.personId,
    hash: input.hash,
    queuedAt: input.now,
    failures: 0,
    retryAt: input.now + MEDIA_UPLOAD_AFTER_PUT_MS,
    parked: false,
  };
  try {
    await set(
      uploadQueueKey(input.personId, input.hash),
      entry,
      input.stores.uploads
    );
    return true;
  } catch (error) {
    console.warn(
      `flow: ${input.hash} could not be queued for upload; it stays on this device`,
      error
    );
    return false;
  }
}
