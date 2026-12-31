export const MAX_GENERATED_MEDIA_BYTES = 100 * 1024 * 1024;
export { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
/** The largest Source video the server reads: RIFE/FILM's application cap. */
export const MAX_INPUT_VIDEO_BYTES = 60 * 1024 * 1024;
/** Leading bytes read to name an input image's format (WebP needs 12). */
export const IMAGE_SNIFF_BYTES = 12;
export const MAX_CONCURRENT_JOBS = 3;
export const ALLOWED_INPUT_IMAGE_MIMES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
];

/**
 * Nothing is added to the media store while its disk has less than this
 * available (`statfs`'s `bavail`): an upload gets 507, and a run result is not
 * filed. With no deletion and no per-person limit before 3.4, this keeps the
 * store from filling the disk the database lives on.
 */
export const MEDIA_FREE_SPACE_FLOOR_BYTES = 5 * 1024 * 1024 * 1024;

/** Leading bytes of a stored file kept aside to type it (`sniffMediaMime`). */
export const MEDIA_SNIFF_BYTES = 4096;
