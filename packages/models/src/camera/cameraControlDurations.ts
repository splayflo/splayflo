import { FAL_MODELS } from "../falModels";
import type { FalModelEntry } from "../types";

/**
 * The clip lengths a camera path may ask for: every duration a camera endpoint
 * publishes, ascending. A path is not tied to one model, so it offers them
 * all; the video node still checks its own model's list at Run.
 */
export function cameraControlDurations(
  entries: readonly FalModelEntry[] = FAL_MODELS
): number[] {
  const seconds = new Set<number>();
  for (const entry of entries) {
    if (entry.camera === undefined) {
      continue;
    }
    for (const duration of entry.capabilities.video?.cameraDurationsSeconds ??
      []) {
      seconds.add(duration);
    }
  }
  return [...seconds].sort((a, b) => a - b);
}
