import * as Y from "yjs";
import { base64ToBytes } from "./base64ToBytes";
import { SYNC_BASE64_PATTERN } from "./constants";

/** A restore's base64 `stateVector` as bytes, or null unless it is base64 (a length that is a multiple of 4) of a state vector Yjs reads. The route and the fake sync server both refuse a null with 422 `invalid_state_vector`. */
export function decodeStateVector(value: string): Uint8Array | null {
  if (!SYNC_BASE64_PATTERN.test(value) || value.length % 4 !== 0) {
    return null;
  }
  const bytes = base64ToBytes(value);
  try {
    Y.decodeStateVector(bytes);
  } catch {
    return null;
  }
  return bytes;
}
