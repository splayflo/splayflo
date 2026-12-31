/**
 * A blob nothing refers to is deleted once a pass first saw it so more than
 * this long ago. A choice, not a measurement (storage seam spec, Decisions):
 * long enough for an undo in a tab left open, or a paste of an old copy.
 */
export const MEDIA_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
/** A device runs at most one pass in this long. */
export const MEDIA_GC_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** The time of this device's last finished pass, as a decimal string. */
export const MEDIA_GC_LAST_RUN_KEY = "flow:media-gc:last-run";
