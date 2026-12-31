import type { MediaErrorResponse } from "@splayflo/wire";
import { HTTP_STATUS } from "@/constants/status";

/** A SHA-256 as the media routes take it: 64 lowercase hex. */
export const MEDIA_HASH_PATTERN = "^[0-9a-f]{64}$";

/** Each refusal's status. */
export const MEDIA_ERROR_STATUS = {
  invalid_request: HTTP_STATUS.BAD_REQUEST,
  hash_mismatch: HTTP_STATUS.BAD_REQUEST,
  payload_too_large: HTTP_STATUS.PAYLOAD_TOO_LARGE,
  unsupported_media_type: HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
  insufficient_storage: HTTP_STATUS.INSUFFICIENT_STORAGE,
  forbidden: HTTP_STATUS.FORBIDDEN,
  not_found: HTTP_STATUS.NOT_FOUND,
} satisfies Record<MediaErrorResponse["code"], number>;

/** Each refusal's words. */
export const MEDIA_ERROR_MESSAGES = {
  invalid_request:
    "A media upload needs a 64-character lowercase hex hash and a body",
  hash_mismatch: "The file's SHA-256 is not the hash it was sent under",
  payload_too_large: "The file is larger than the media store keeps",
  unsupported_media_type:
    "The file is not an image, audio or video type Muse keeps",
  insufficient_storage: "The media store is full; try again later",
  forbidden: "You may not store media",
  not_found: "No such file",
} satisfies Record<MediaErrorResponse["code"], string>;
