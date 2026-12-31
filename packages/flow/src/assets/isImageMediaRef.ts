import type { MediaRef } from "./types";

export function isImageMediaRef(
  ref: MediaRef
): ref is Extract<MediaRef, { kind: "image" }> {
  return ref.kind === "image";
}
