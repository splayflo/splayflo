import {
  GOOGLE_CHAT_ASPECT_RATIOS,
  GOOGLE_CHAT_IMAGE_SETTING_KEYS,
  GOOGLE_CHAT_OUTPUT_FORMATS,
} from "./constants";
import type { ModelCapabilities } from "./types";
import { isRecord } from "./utils/isRecord";
import { stringArray } from "./utils/stringArray";

const GOOGLE_PREFIX = "google/";

export function deriveChatCapabilities(
  raw: Record<string, unknown>
): ModelCapabilities {
  const tags = stringArray(raw.tags);
  const modalities = isRecord(raw.modalities) ? raw.modalities : {};
  const emitsImage = stringArray(modalities.output).includes("image");
  const isGoogle =
    typeof raw.id === "string" && raw.id.startsWith(GOOGLE_PREFIX);
  // Only the google `imageConfig` namespace has a verified mapping on this
  // path. No namespace is invented for any other family.
  const offersImageConfig = emitsImage && isGoogle;

  return {
    path: "chat",
    acceptsImageInput: tags.includes("vision"),
    supportsMask: false,
    settings: offersImageConfig ? GOOGLE_CHAT_IMAGE_SETTING_KEYS : [],
    ...(offersImageConfig
      ? {
          aspectRatios: GOOGLE_CHAT_ASPECT_RATIOS,
          outputFormats: GOOGLE_CHAT_OUTPUT_FORMATS,
        }
      : {}),
    imageInputSource: "catalog",
    settingsSource: offersImageConfig ? "probe" : "default",
  };
}
