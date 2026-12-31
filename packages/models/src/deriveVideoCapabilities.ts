import { IMAGE_TO_VIDEO_OPERATION, VIDEO_UI_SETTING_KEYS } from "./constants";
import type { ModelCapabilities, VideoSettingKey } from "./types";
import { isRecord } from "./utils/isRecord";
import { numberArray } from "./utils/numberArray";
import { stringArray } from "./utils/stringArray";

export function deriveVideoCapabilities(
  raw: Record<string, unknown>
): ModelCapabilities {
  const published = isRecord(raw.video_capabilities)
    ? raw.video_capabilities
    : {};
  const limits = isRecord(published.input_limits) ? published.input_limits : {};
  const imageLimit = isRecord(limits.image) ? limits.image : {};
  const maxCount =
    typeof imageLimit.max_count === "number" &&
    Number.isFinite(imageLimit.max_count)
      ? imageLimit.max_count
      : undefined;

  const operations = stringArray(published.supported_operations);
  const aspectRatios = stringArray(published.supported_aspect_ratios);
  const durationsSeconds = numberArray(published.supported_durations_seconds);

  // A key with no published domain is a control we cannot render honestly.
  const domains: Readonly<Record<VideoSettingKey, boolean>> = {
    aspectRatio: aspectRatios.length > 0,
    duration: durationsSeconds.length > 0,
    resolution: false,
    generateAudio: false,
    promptExpansionMode: false,
    seed: false,
  };
  const settings = VIDEO_UI_SETTING_KEYS.filter((key) => domains[key]);

  return {
    path: "video",
    acceptsImageInput: operations.includes(IMAGE_TO_VIDEO_OPERATION),
    ...(maxCount === undefined ? {} : { verifiedMaxInputImages: maxCount }),
    supportsMask: false,
    settings: [],
    video: {
      operations,
      resolutions: stringArray(published.supported_resolutions),
      aspectRatios,
      durationsSeconds,
      ...(typeof published.generate_audio === "boolean"
        ? { generatesAudio: published.generate_audio }
        : {}),
      settings,
    },
    imageInputSource: "catalog",
    settingsSource: "catalog",
  };
}
