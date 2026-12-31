import * as encoding from "lib0/encoding";
import { writeUpdate } from "y-protocols/sync";

/** An Update message carrying a V1 update. */
export function updateMessage(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  writeUpdate(encoder, update);
  return encoding.toUint8Array(encoder);
}
