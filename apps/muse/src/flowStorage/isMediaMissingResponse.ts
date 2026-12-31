import { isRecord } from "@splayflo/flow";
import type { MediaMissingResponse } from "@splayflo/wire";

/** `{ missing: string[] }`, as `POST /api/muse/media/missing` answers 200. */
export function isMediaMissingResponse(
  payload: unknown
): payload is MediaMissingResponse {
  return (
    isRecord(payload) &&
    Array.isArray(payload.missing) &&
    payload.missing.every((hash) => typeof hash === "string")
  );
}
