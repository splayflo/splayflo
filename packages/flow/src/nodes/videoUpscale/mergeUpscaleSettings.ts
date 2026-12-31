import type { VideoUpscaleSettings } from "./types";

/**
 * Applies a patch to the stored choices. An undefined value removes its key:
 * the canvas document cannot hold `undefined` inside a value.
 */
export function mergeUpscaleSettings(
  current: VideoUpscaleSettings,
  patch: VideoUpscaleSettings
): VideoUpscaleSettings {
  const merged: Record<string, unknown> = { ...current, ...patch };
  const next: VideoUpscaleSettings = {};
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined) {
      continue;
    }
    if (key === "sizeMode" && (value === "resolution" || value === "scale")) {
      next.sizeMode = value;
    } else if (
      (key === "scaleRatio" || key === "targetFps" || key === "bitDepth") &&
      typeof value === "number"
    ) {
      next[key] = value;
    } else if (
      (key === "targetResolution" ||
        key === "geminiResolution" ||
        key === "enhancementTier" ||
        key === "enhancementPreset" ||
        key === "fidelity") &&
      typeof value === "string"
    ) {
      next[key] = value;
    }
  }
  return next;
}
