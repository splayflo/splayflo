import { get } from "idb-keyval";
import { isUploadQueueEntry } from "./isUploadQueueEntry";
import type { MediaStores, UploadQueueEntry } from "./types";

/** The entry under `key`, or undefined for none and for junk. */
export async function readUploadQueueEntry(
  stores: MediaStores,
  key: string
): Promise<UploadQueueEntry | undefined> {
  const value: unknown = await get(key, stores.uploads);
  return isUploadQueueEntry(value) ? value : undefined;
}
