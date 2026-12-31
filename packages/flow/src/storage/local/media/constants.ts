export const ASSET_DB_NAME = "splayflo-assets";
export const ASSET_STORE_NAME = "blobs";
/**
 * Asset id → the time a cleanup pass first saw the blob unreferenced. A
 * database of its own: idb-keyval opens a database with one store and never
 * upgrades it (`idb-keyval/dist/index.js:9-16`).
 */
export const MEDIA_MARKS_DB_NAME = "splayflo-media-marks";
export const MEDIA_MARKS_STORE_NAME = "marks";
/**
 * The upload queue: `<personId>|<hash>` → an `UploadQueueEntry`, one per file
 * a person stored that the server may still lack (media store spec §5). Only
 * the local kind with a media remote ever opens it.
 */
export const MEDIA_UPLOADS_DB_NAME = "splayflo-media-uploads";
export const MEDIA_UPLOADS_STORE_NAME = "queue";
/**
 * A fresh entry is due this long after its `put`, so no pass asks about it
 * sooner: a run's result is filed by the server well within it.
 */
export const MEDIA_UPLOAD_AFTER_PUT_MS = 2000;
/**
 * Without Web Locks nothing orders a `put`'s entry before its blob, so an
 * entry whose blob is missing is dropped only once it is this old.
 */
export const MEDIA_UPLOAD_GONE_GRACE_MS = 60_000;
/** A failed upload waits this long before its file is tried again, doubled per earlier failure. */
export const MEDIA_UPLOAD_ENTRY_RETRY_MS = 60_000;
/**
 * The failure that parks an entry: kept, logged once, and never tried again
 * automatically (media store spec, Decisions row 16).
 */
export const MEDIA_UPLOAD_MAX_FAILURES = 8;
/**
 * The longest wait an entry can be given: the wait after the seventh failure
 * (64 minutes). A pass writes a `retryAt` further ahead, left by a clock that
 * ran ahead, back to now plus this.
 */
export const MEDIA_UPLOAD_ENTRY_RETRY_MAX_MS =
  MEDIA_UPLOAD_ENTRY_RETRY_MS * 2 ** (MEDIA_UPLOAD_MAX_FAILURES - 2);
/**
 * After a pass that ended early or could not run, the next one waits this
 * long, doubled per such pass in a row, up to `MEDIA_UPLOAD_RETRY_MAX_MS`.
 */
export const MEDIA_UPLOAD_RETRY_MS = 5000;
export const MEDIA_UPLOAD_RETRY_MAX_MS = 5 * 60 * 1000;
/**
 * Downloads one tab runs at once. With the one upload a pass sends and the
 * job event stream, a Muse tab holds at most 4 of the 6 HTTP/1.1
 * connections local development and the rehearsal allow.
 */
export const MEDIA_DOWNLOAD_CONCURRENCY = 2;
