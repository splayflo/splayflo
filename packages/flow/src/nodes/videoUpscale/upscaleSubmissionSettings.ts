import type { SubmissionManifest } from "@splayflo/wire";
import type { EffectiveUpscaleSettings } from "./types";

/**
 * The settings a render sends, every one explicit. Resolution mode sends the
 * resolution, Scale mode the ratio, never both: the request says what the
 * card shows.
 */
export function upscaleSubmissionSettings(
  settings: EffectiveUpscaleSettings
): SubmissionManifest["settings"] {
  let size: SubmissionManifest["settings"] = [];
  if (settings.sizeMode === "resolution") {
    size = [
      {
        key: "targetResolution",
        value: settings.targetResolution,
        origin: "explicit",
      },
    ];
  } else if (settings.scaleRatio !== undefined) {
    size = [
      { key: "scaleRatio", value: settings.scaleRatio, origin: "explicit" },
    ];
  }
  return [
    ...size,
    { key: "targetFps", value: settings.targetFps, origin: "explicit" },
    {
      key: "enhancementTier",
      value: settings.enhancementTier,
      origin: "explicit",
    },
    {
      key: "enhancementPreset",
      value: settings.enhancementPreset,
      origin: "explicit",
    },
    { key: "fidelity", value: settings.fidelity, origin: "explicit" },
    { key: "bitDepth", value: settings.bitDepth, origin: "explicit" },
  ];
}
