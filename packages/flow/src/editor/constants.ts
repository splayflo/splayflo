/** A save of the open canvas failed; shown once per run of failures. */
export const SAVE_FAILED_MESSAGE =
  "This canvas could not be saved. Your next change will try again.";

/**
 * A legacy node's history could not be read, so the canvas opened without
 * migrating its legacy nodes. Nothing migrated was saved; a reload tries
 * again.
 */
export const LEGACY_HYDRATE_FAILED_MESSAGE =
  "This canvas's older nodes could not be updated. Reload to try again.";

/** Another tab saved this canvas, and reloading it here failed. */
export const STALE_RELOAD_FAILED_MESSAGE =
  "This canvas changed in another tab and could not be reloaded. Reload the page.";
