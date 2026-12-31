import { fromBase64 } from "lib0/buffer";

/** The bytes a base64 text holds, as an array of their own. */
export function base64ToBytes(text: string): Uint8Array {
  return fromBase64(text);
}
