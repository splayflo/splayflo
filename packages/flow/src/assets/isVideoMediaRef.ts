import type { MediaRef } from "./types";

export function isVideoMediaRef(
  ref: MediaRef
): ref is Extract<MediaRef, { kind: "video" }> {
  return ref.kind === "video";
}
