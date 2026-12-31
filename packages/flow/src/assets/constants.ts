/** Images with either dimension above this are downscaled on import. */
export const MAX_IMAGE_DIMENSION = 4096;
/** Images larger than this (bytes) are downscaled on import. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const NORMALIZED_IMAGE_MIME = "image/webp";
export const NORMALIZED_IMAGE_QUALITY = 0.9;
/** Longest edge of an image sent to the naming model - enough to read a subject. */
export const NAME_IMAGE_MAX_DIMENSION = 768;
/** Longest edge of a generated preview - 2x the 96px strip tile. */
export const THUMB_MAX_DIMENSION = 192;
export const THUMB_DB_NAME = "splayflo-thumbs";
export const THUMB_STORE_NAME = "thumbs";
/** Video poster generation gives up after this and falls back to a placeholder. */
export const VIDEO_POSTER_TIMEOUT_MS = 2000;
