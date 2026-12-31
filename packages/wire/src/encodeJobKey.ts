import { JOB_KEY_PREFIX } from "./constants";

/** UTF-8 → unpadded base64url, prefixed. The inverse is `decodeJobKey`. */
export function encodeJobKey(jobId: string): string {
  const bytes = new TextEncoder().encode(jobId);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64url = btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `${JOB_KEY_PREFIX}${base64url}`;
}
