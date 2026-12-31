/** An image job is read at its host this often while it runs (images finish in seconds). */
export const WATCH_IMAGE_MS = 1000;

/** A video job's first wait between host reads, and after a failed read. */
export const WATCH_BASE_MS = 700;

/** The longest wait between host reads. */
export const WATCH_MAX_MS = 15_000;

/** Waits between successful reads of a Kie job that is still active. */
export const WATCH_KIE_MS: readonly number[] = [2000, 4000, 8000];
/** Park an unconfirmed Kie task after a finite run of failed lookups. */
export const WATCH_KIE_LOOKUP_ATTEMPTS = 5;

/** The backstop: how often the watcher looks for a watched row it is not holding. */
export const WATCH_SCAN_MS = 60_000;

/** Rows found at boot (or by the scan) are saved this many at a time. */
export const BOOT_SAVE_CONCURRENCY = 2;

/** A file someone else is saving is looked at again after this long. */
export const CLAIM_RECHECK_MS = 1000;

export const PROVIDER_LOST_ERROR = "The provider no longer holds this job";

export const RESULT_TOO_LARGE_ERROR =
  "The result is larger than the server keeps";

export const RESULT_SAVING_ERROR = "The result is being saved";
