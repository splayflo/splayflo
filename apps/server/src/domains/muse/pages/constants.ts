import {
  PAGE_NAME_MAX_CHARS,
  type PageErrorCode,
  type StoredMediaType,
} from "@splayflo/wire";
import { HTTP_STATUS } from "@/constants/status";

/** Each refusal's status. */
export const PAGE_ERROR_STATUS = {
  invalid_request: HTTP_STATUS.BAD_REQUEST,
  taken: HTTP_STATUS.CONFLICT,
  media_missing: HTTP_STATUS.CONFLICT,
  not_found: HTTP_STATUS.NOT_FOUND,
} satisfies Record<PageErrorCode, number>;

/** Each refusal's words. */
export const PAGE_ERROR_MESSAGES = {
  invalid_request: `A page needs a 22-character id, the hashes of two PNG, JPEG or WebP files, a known convention, a name of 1 to ${PAGE_NAME_MAX_CHARS} characters and a canvas id`,
  taken: "Another person's page has this id",
  media_missing:
    "The server does not hold both files for you; upload them first",
  not_found: "This page isn't available",
} satisfies Record<PageErrorCode, string>;

/** The stored types a page's picture and depth map may have. */
export const PAGE_FILE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] satisfies readonly StoredMediaType[];

/** The open answers: never indexed by a search engine. */
export const PAGE_ROBOTS = "noindex";

/** A page file's address names its bytes, so it may be kept for a year. */
export const PAGE_MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
