export const ABSENT_FINGERPRINT = "absent";
/**
 * The prefix of every fingerprint the synced kind's `load` answers,
 * `synced:<n>` with n counting the tab's loads from 1 (sync spec §7): it
 * names the load, so a lease taken with it carries that load's `loaded`. The
 * synced session never compares fingerprints for ownership: a document
 * merges whatever another tab stored. Never a stored text's fingerprint.
 */
export const SYNCED_FINGERPRINT = "synced";
export const CANVAS_META_KEY_PREFIX = "flow:canvas-meta:v1:";
export const CANVAS_LAST_OPENED_KEY = "flow:canvas-last-opened:v1";
export const CANVAS_LOCK_PREFIX = "flow:canvas:";
export const CANVAS_INDEX_LOCK = "flow:canvas-index";
/** Held while a blob is stored or deleted, so a put never races a delete. */
export const MEDIA_LOCK = "flow:media";
/** Held, with `ifAvailable`, for a whole cleanup pass: two tabs never run one at once. */
export const MEDIA_GC_LOCK = "flow:media-gc";
/**
 * Delay media cleanup during startup to give the first canvas time to load
 * and hydrate.
 */
export const MEDIA_GC_DELAY_MS = 10_000;
/** Held, with `ifAvailable`, for a whole upload pass: two tabs never run one at once. */
export const MEDIA_UPLOAD_LOCK = "flow:media-upload";
/**
 * How long after the app opens its first upload pass starts: with the
 * cleanup pass, past the first canvas's load and hydrate.
 */
export const MEDIA_UPLOAD_DELAY_MS = 10_000;
/** `localStorage`: this browser's device id, a UUID minted once (sync spec §6). */
export const DEVICE_ID_KEY = "flow:device-id:v1";
/**
 * The `reason` a route's loader gives when `list()` answers `unknown`: the
 * list is shown as a failed read, and nothing is created (sync spec §7).
 */
export const LIST_UNKNOWN_REASON =
  "The canvas list has not arrived on this device yet";
/** The `reason` a route's loader gives when `load` answers `waiting`. */
export const CANVAS_WAITING_REASON =
  "This canvas has not arrived on this device yet";
/**
 * The `reason` the synced kind's `readForExport` answers while the canvas is
 * not current on this device (sync spec §7: it waits until the canvas is
 * current, and refuses otherwise).
 */
export const CANVAS_NOT_CURRENT_REASON =
  "This canvas is not up to date on this device; exporting it needs a connection";
