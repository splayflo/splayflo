import { isRecord } from "@/utils/isRecord";
import { DEFAULT_UPSCALE_MODEL } from "./constants";
import { mergeUpscaleSettings } from "./mergeUpscaleSettings";
import { toVideoRef } from "./toVideoRef";
import type { VideoMediaRef, VideoUpscaleSettings } from "./types";

/** Upscale Video's own data, typed. A value of the wrong type counts as unchosen. */
export function readVideoUpscaleData(data: Record<string, unknown>): {
  modelRef: string;
  settings: VideoUpscaleSettings;
  media: VideoMediaRef | null;
} {
  const raw = isRecord(data.settings) ? data.settings : {};
  return {
    modelRef:
      typeof data.modelRef === "string" && data.modelRef.length > 0
        ? data.modelRef
        : DEFAULT_UPSCALE_MODEL,
    // Merging onto nothing keeps only the keys of the right type.
    settings: mergeUpscaleSettings(
      {},
      {
        sizeMode:
          raw.sizeMode === "resolution" || raw.sizeMode === "scale"
            ? raw.sizeMode
            : undefined,
        targetResolution:
          typeof raw.targetResolution === "string"
            ? raw.targetResolution
            : undefined,
        geminiResolution:
          typeof raw.geminiResolution === "string"
            ? raw.geminiResolution
            : undefined,
        scaleRatio:
          typeof raw.scaleRatio === "number" ? raw.scaleRatio : undefined,
        targetFps:
          typeof raw.targetFps === "number" ? raw.targetFps : undefined,
        enhancementTier:
          typeof raw.enhancementTier === "string"
            ? raw.enhancementTier
            : undefined,
        enhancementPreset:
          typeof raw.enhancementPreset === "string"
            ? raw.enhancementPreset
            : undefined,
        fidelity: typeof raw.fidelity === "string" ? raw.fidelity : undefined,
        bitDepth: typeof raw.bitDepth === "number" ? raw.bitDepth : undefined,
      }
    ),
    media: toVideoRef(data.media),
  };
}
