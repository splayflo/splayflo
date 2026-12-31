import { JOB_KEY_PREFIX } from "./constants";
import { encodeJobKey } from "./encodeJobKey";

const BASE64URL_BODY = /^[A-Za-z0-9_-]+$/;

/**
 * Returns the original id, or `null` for anything the server must refuse with
 * `400` and zero state changes: wrong prefix, non-base64url characters, padded
 * or otherwise noncanonical bodies, and invalid UTF-8.
 *
 * Canonicality is checked by re-encoding rather than by inspecting trailing
 * bits: two distinct keys must never address one row.
 */
export function decodeJobKey(key: string): string | null {
  if (!key.startsWith(JOB_KEY_PREFIX)) {
    return null;
  }
  const body = key.slice(JOB_KEY_PREFIX.length);
  if (!BASE64URL_BODY.test(body)) {
    return null;
  }
  const padded =
    body.replaceAll("-", "+").replaceAll("_", "/") +
    "=".repeat((4 - (body.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    return null;
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  return encodeJobKey(decoded) === key ? decoded : null;
}
