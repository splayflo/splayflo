import type { ResolvedSetting } from "@splayflo/models";
import type {
  LlmAudioSettings,
  LlmImageSettings,
  LlmVideoSettings,
} from "./types";

/**
 * The settings a contract media run sent, as its generation record keeps
 * them: every key the history knows, with a value of its type. The frozen
 * manifest that holds them leaves the ledger once the job is submitted, so
 * this record is what version details and a viewer read about the run.
 */
export function operationRunSettings(
  modality: "image" | "video" | "audio",
  settings: readonly ResolvedSetting[]
):
  | { modality: "audio"; settings: LlmAudioSettings }
  | { modality: "image"; settings: LlmImageSettings }
  | { modality: "video"; settings: LlmVideoSettings } {
  const value = (key: string) =>
    settings.find((setting) => setting.key === key)?.value;
  const text = (key: string) => {
    const found = value(key);
    return typeof found === "string" ? { [key]: found } : {};
  };
  const number = (key: string) => {
    const found = value(key);
    return typeof found === "number" ? { [key]: found } : {};
  };
  const flag = (key: string) => {
    const found = value(key);
    return typeof found === "boolean" ? { [key]: found } : {};
  };

  if (modality === "audio") {
    return {
      modality,
      settings: {
        ...number("duration"),
        ...number("promptInfluence"),
        ...flag("loop"),
      },
    };
  }
  if (modality === "image") {
    const resolution = value("imageResolution") ?? value("resolution");
    return {
      modality,
      settings: {
        ...text("aspectRatio"),
        ...text("background"),
        ...text("imageSize"),
        ...(typeof resolution === "string"
          ? { imageResolution: resolution }
          : {}),
        ...text("quality"),
        ...text("outputFormat"),
        ...flag("expandPrompt"),
        ...number("seed"),
      },
    };
  }
  return {
    modality,
    settings: {
      ...number("duration"),
      ...text("resolution"),
      ...text("aspectRatio"),
      ...flag("generateAudio"),
      ...text("promptExpansionMode"),
      ...number("framesBetween"),
      ...flag("loop"),
      ...number("seed"),
    },
  };
}
