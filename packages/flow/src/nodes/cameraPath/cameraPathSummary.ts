import type { CameraPath } from "@splayflo/models";

/** A wired path in a few words, e.g. `3 keyframes · 6s`. */
export function cameraPathSummary(path: CameraPath): string {
  return `${path.keyframes.length} keyframes · ${path.duration}s`;
}
