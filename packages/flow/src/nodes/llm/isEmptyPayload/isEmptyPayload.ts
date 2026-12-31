/**
 * Whether a wired input produced nothing. Not `payloadToString`: that turns
 * an image payload into "" and would call every picture empty.
 */
export function isEmptyPayload(payload: unknown): boolean {
  if (payload === undefined || payload === null) {
    return true;
  }
  return typeof payload === "string" && payload.trim() === "";
}
