import { DEFAULT_DEPTH_PREVIEW_SETTINGS } from "@/components/Flow/depthPreview/constants";
import type { DepthPreviewSettings } from "@/components/Flow/depthPreview/types";

export function readDepthPreviewSettings(
  data: Record<string, unknown>
): DepthPreviewSettings {
  return {
    convention:
      data.convention === "grayscale-near-white" ||
      data.convention === "grayscale-near-black" ||
      data.convention === "marigold-spectral"
        ? data.convention
        : DEFAULT_DEPTH_PREVIEW_SETTINGS.convention,
    strength:
      typeof data.strength === "number" && Number.isFinite(data.strength)
        ? Math.min(100, Math.max(0, data.strength))
        : DEFAULT_DEPTH_PREVIEW_SETTINGS.strength,
    speed:
      data.speed === "mellow" ||
      data.speed === "normal" ||
      data.speed === "fast"
        ? data.speed
        : DEFAULT_DEPTH_PREVIEW_SETTINGS.speed,
    playing:
      typeof data.playing === "boolean"
        ? data.playing
        : DEFAULT_DEPTH_PREVIEW_SETTINGS.playing,
    motion:
      data.motion === "sway" ||
      data.motion === "orbit" ||
      data.motion === "eight"
        ? data.motion
        : DEFAULT_DEPTH_PREVIEW_SETTINGS.motion,
  };
}
