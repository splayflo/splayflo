import { toBase64 } from "lib0/buffer";

/** The bytes as base64 (the restore route's `canvasUpdate` and `stateVector`), through lib0 so the package needs no Node or DOM API of its own. */
export function bytesToBase64(bytes: Uint8Array): string {
  return toBase64(bytes);
}
