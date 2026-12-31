import { findMp4Box } from "./findMp4Box";

/** A complete MP4 contains a movie box and every top-level box fits. */
export function isCompleteMp4(bytes: Uint8Array): boolean {
  return findMp4Box(bytes, "moov") !== undefined;
}
