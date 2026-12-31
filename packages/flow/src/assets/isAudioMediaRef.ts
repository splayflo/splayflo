import type { MediaRef } from "./types";

export function isAudioMediaRef(
  ref: MediaRef
): ref is Extract<MediaRef, { kind: "audio" }> {
  return ref.kind === "audio";
}
