import { isRecord } from "@splayflo/flow";
import type { MediaErrorResponse } from "@splayflo/wire";

/** The statuses the media upload route refuses a file with. */
const REFUSAL_STATUSES: ReadonlySet<number> = new Set([400, 403, 413, 415]);

/** The codes that say the server will never take this file from this person. */
const REFUSAL_CODES: ReadonlySet<MediaErrorResponse["code"]> = new Set([
  "invalid_request",
  "hash_mismatch",
  "payload_too_large",
  "unsupported_media_type",
  "forbidden",
]);

/**
 * True for an upload reply that refuses the file for good: a 400, 403, 413 or
 * 415 whose body is the media route's own `MediaErrorResponse` with one of
 * the refusal codes. Any other 403 or 413 (the gate's "Origin not allowed",
 * Bun's or a proxy's bare 413) says nothing about the file, so its entry
 * must stay and be sent again.
 */
export function isUploadRefusal(status: number, text: string): boolean {
  if (!REFUSAL_STATUSES.has(status)) {
    return false;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return false;
  }
  return (
    isRecord(payload) &&
    typeof payload.error === "string" &&
    [...REFUSAL_CODES].some((code) => code === payload.code)
  );
}
