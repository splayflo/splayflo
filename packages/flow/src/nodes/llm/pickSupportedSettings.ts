import type { ImageSettingKey, ModelCapabilities } from "@splayflo/models";
import type { LlmImageSettings } from "./types";

/** Our transport constraint, mirrored from the route's `t.Integer({minimum:0})`. */
const MIN_SEED = 0;

function keepString(
  value: string | undefined,
  domain: readonly string[] | undefined
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  // `auto` is the picker's own sentinel, never a provider value.
  if (value === "auto") {
    return undefined;
  }
  if (domain === undefined) {
    // Free-form provider value.
    return value;
  }
  return domain.includes(value) ? value : undefined;
}

/**
 * Filters on keys and values: a persisted `webp` is dropped when the new model
 * allows only png/jpeg, even though both models list `outputFormat`.
 * Persisted node data is left intact, so switching back restores the values.
 */
export function pickSupportedSettings(
  settings: LlmImageSettings | undefined,
  capabilities: ModelCapabilities | undefined
): LlmImageSettings | undefined {
  if (settings === undefined || capabilities === undefined) {
    return undefined;
  }
  const listed = (key: ImageSettingKey) => capabilities.settings.includes(key);
  const next: LlmImageSettings = {};

  const aspectRatio = listed("aspectRatio")
    ? keepString(settings.aspectRatio, capabilities.aspectRatios)
    : undefined;
  if (aspectRatio !== undefined) {
    next.aspectRatio = aspectRatio;
  }
  const imageSize = listed("imageSize")
    ? keepString(settings.imageSize, capabilities.imageSizes)
    : undefined;
  if (imageSize !== undefined) {
    next.imageSize = imageSize;
  }
  const quality = listed("quality")
    ? keepString(settings.quality, capabilities.qualities)
    : undefined;
  if (quality !== undefined) {
    next.quality = quality;
  }
  const outputFormat = listed("outputFormat")
    ? keepString(settings.outputFormat, capabilities.outputFormats)
    : undefined;
  if (outputFormat !== undefined) {
    next.outputFormat = outputFormat;
  }

  if (listed("seed") && settings.seed !== undefined) {
    const min = Math.max(MIN_SEED, capabilities.seedRange?.min ?? MIN_SEED);
    const max = capabilities.seedRange?.max;
    if (
      Number.isInteger(settings.seed) &&
      settings.seed >= min &&
      (max === undefined || settings.seed <= max)
    ) {
      next.seed = settings.seed;
    }
  }

  return Object.keys(next).length === 0 ? undefined : next;
}
