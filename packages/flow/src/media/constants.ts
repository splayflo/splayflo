import { MIME_EXTENSIONS } from "@splayflo/sync";

export { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
export const MAX_IMPORTED_MEDIA_BYTES = 100 * 1024 * 1024;
export const DECODE_TIMEOUT_MS = 10_000;
export const ALLOWED_INPUT_IMAGE_MIMES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
];
export { MIME_EXTENSIONS, MODEL_MIME_EXTENSIONS } from "@splayflo/sync";

/** The formats this app can decode, name and render. Derived so it cannot drift. */
export const SUPPORTED_MEDIA_MIMES: readonly string[] =
  Object.keys(MIME_EXTENSIONS);

/**
 * `accept` for the media file input. Carries both mime types and extensions:
 * Finder resolves mime to UTI and misses some mappings, so the extensions are
 * what actually filter the dialog on macOS.
 *
 * This is a hint, never a gate — the user can switch the dialog to "All Files",
 * and drag-and-drop ignores `accept` entirely. `screenMediaFiles` enforces.
 */
export const MEDIA_FILE_ACCEPT: string = [
  ...SUPPORTED_MEDIA_MIMES,
  ...Object.values(MIME_EXTENSIONS).map((extension) => `.${extension}`),
].join(",");

/**
 * Formats common enough on phones and Macs to be worth naming in the rejection,
 * each with the way out. Deliberately short and knowingly incomplete: anything
 * absent falls back to the generic message.
 */
export const UNSUPPORTED_MEDIA_HINTS: Readonly<Record<string, string>> = {
  ".heic": "HEIC photos aren't supported — export as JPEG",
  ".heif": "HEIF photos aren't supported — export as JPEG",
  ".mov": "MOV videos aren't supported — convert to MP4",
  ".avi": "AVI videos aren't supported — convert to MP4",
  ".mkv": "MKV videos aren't supported — convert to MP4",
  ".wmv": "WMV videos aren't supported — convert to MP4",
};

/**
 * Above this many vision-eligible images in one import, auto-naming skips the
 * vision route for the batch. A contact sheet is read by its thumbnails; paying
 * for a model-written label per photo buys nothing at that size, and the sparkle
 * stays available on any node whose name you do want.
 */
export const BATCH_VISION_NAMING_LIMIT = 8;

/**
 * Files stored at once. Low because a single file runs to
 * MAX_IMPORTED_MEDIA_BYTES and decoding is neither cheap nor cancellable
 * mid-frame; a wide fan-out competes with the canvas for the main thread.
 */
export const MEDIA_STORE_CONCURRENCY = 3;

/**
 * Vision naming requests in flight at once. Naming is an enhancement, so it
 * must never be the reason a canvas feels busy — and a batch import would
 * otherwise fire one request per image simultaneously.
 */
export const NAME_REQUEST_CONCURRENCY = 3;

/** Gutter between imported cards, both axes. */
export const MEDIA_IMPORT_GRID_GAP_PX = 32;
