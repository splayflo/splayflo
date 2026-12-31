import type { FalSettingKey } from "@splayflo/models";

export const FAL_QUEUE_BASE_URL = "https://queue.fal.run";
// Exact result origins used by fal's media contracts. Queue credentials stay on the queue.
export const FAL_MEDIA_ORIGINS: ReadonlySet<string> = new Set([
  "https://fal.media",
  "https://v3.fal.media",
  "https://v3b.fal.media",
]);
export const FAL_MEDIA_MAX_REDIRECTS = 3;
export const FAL_MASK_MAX_BYTES = 10 * 1024 * 1024;
export const FAL_MEDIA_TOO_LARGE =
  "fal returned media exceeding the result byte limit";

export const FAL_PRICING_URL = "https://api.fal.ai/v1/models/pricing";

export const FAL_REJECTED_SUBMIT_STATUSES: readonly number[] = [
  400, 401, 403, 404, 413, 415, 422,
];

/**
 * Result GET answers that end the job: fal's model errors are all 422 and
 * documented as never retryable (fal.ai/docs/model-apis/errors). Its request
 * errors (400, 499, 5xx) are not on the list: fal has answered "Request is
 * still in progress" on the result URL, so those are retried as before.
 */
export const FAL_REFUSED_RESULT_STATUSES: readonly number[] = [422];
export const FAL_SAM3D_NO_MASKS = "Auto-segmentation produced no masks.";

/** The longest reason kept from a fal error body; its `input` can echo megabytes of images. */
export const FAL_ERROR_MAX_CHARS = 300;

export const FAL_SETTING_ORDER: readonly FalSettingKey[] = [
  "aspectRatio",
  "imageSize",
  "resolution",
  "duration",
  "outputFormat",
  "generateAudio",
  "promptExpansionMode",
  "seed",
];

/** fal's CDN upload start, as `@fal-ai/client` 1.10.1 calls it for a file under 90 MB. */
export const FAL_STORAGE_INITIATE_URL =
  "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3";

/** One Source video upload, both calls together: 60 MiB at 4 Mbps takes about two minutes. */
export const FAL_UPLOAD_TIMEOUT_MS = 180_000;
