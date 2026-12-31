import type { UseStore } from "idb-keyval";
import type { SendQueuedOptions, UploadPassResult } from "@/storage/types";

/** One storage's media stores (`createMediaStores`): blobs, cleanup marks and the upload queue. */
export type MediaStores = {
  assets: UseStore;
  marks: UseStore;
  uploads: UseStore;
};

/** One file waiting to go to the server, under `uploadQueueKey(personId, hash)`. */
export type UploadQueueEntry = {
  /** A fresh `crypto.randomUUID()` on every `put`: a pass writes over its own entry only. */
  entryId: string;
  personId: string;
  hash: string;
  queuedAt: number;
  /** Failed uploads so far; at `MEDIA_UPLOAD_MAX_FAILURES` the entry parks. */
  failures: number;
  /** No pass sends it before this time. */
  retryAt: number;
  /** Never tried again automatically; a new `put` of the same bytes unparks it. */
  parked: boolean;
};

/** One tab's upload schedule (media store spec §5, "The schedule"). */
export type UploadSchedule = {
  /** A `put` queued a file. */
  notePut: () => void;
  /** `media.sendQueued`: a pass now, or the running pass's result. Never rejects. */
  sendQueued: (options?: SendQueuedOptions) => Promise<UploadPassResult>;
};

/** A tab's downloads from the server: two at a time, one per hash. */
export type MediaDownloads = {
  /** The blob from the server, now stored here too; undefined for a 404. */
  fetch: (hash: string) => Promise<Blob | undefined>;
};
