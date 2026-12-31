/** Socket payloads are unknown; only a string can be folded into a prompt. */
export function payloadToString(payload: unknown): string {
  return typeof payload === "string" ? payload : "";
}
