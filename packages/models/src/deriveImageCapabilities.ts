import {
  DEFAULT_IMAGE_SETTING_KEYS,
  IMAGE_MODEL_CAPABILITIES,
} from "./constants";
import type { ModelCapabilities } from "./types";

export function deriveImageCapabilities(
  raw: Record<string, unknown>
): ModelCapabilities {
  const override =
    typeof raw.id === "string" &&
    Object.hasOwn(IMAGE_MODEL_CAPABILITIES, raw.id)
      ? IMAGE_MODEL_CAPABILITIES[raw.id]
      : undefined;

  if (override === undefined) {
    return {
      path: "image",
      // No catalog field settles this either way, so the default is a bet. "Yes"
      // costs, at worst, one failed request carrying the provider's own error;
      // "no" hides the model and leaves nobody a way to find out it was wrong.
      // Only a measured refusal disables a model - see IMAGE_MODEL_CAPABILITIES.
      acceptsImageInput: true,
      supportsMask: false,
      settings: DEFAULT_IMAGE_SETTING_KEYS,
      imageInputSource: "default",
      settingsSource: "default",
    };
  }

  // Each half takes the provenance of its own evidence; a hit on one does not
  // colour the other.
  return {
    path: "image",
    acceptsImageInput: override.acceptsImageInput,
    ...(override.verifiedMaxInputImages === undefined
      ? {}
      : { verifiedMaxInputImages: override.verifiedMaxInputImages }),
    supportsMask: override.supportsMask,
    settings: override.settings,
    ...(override.aspectRatios === undefined
      ? {}
      : { aspectRatios: override.aspectRatios }),
    ...(override.imageSizes === undefined
      ? {}
      : { imageSizes: override.imageSizes }),
    ...(override.outputFormats === undefined
      ? {}
      : { outputFormats: override.outputFormats }),
    ...(override.qualities === undefined
      ? {}
      : { qualities: override.qualities }),
    ...(override.seedRange === undefined
      ? {}
      : { seedRange: override.seedRange }),
    imageInputSource: override.imageInputSource,
    settingsSource: override.settingsSource,
  };
}
