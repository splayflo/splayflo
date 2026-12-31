import {
  durationsForRun,
  type ModelCapabilities,
  type VideoSettingKey,
} from "@splayflo/models";
import type { LlmVideoSettings } from "./types";

export function pickSupportedVideoSettings(
  settings: LlmVideoSettings | undefined,
  capabilities: ModelCapabilities | undefined,
  hasCameraPath: boolean
): { ok: true; settings?: LlmVideoSettings } | { ok: false; error: string } {
  const video = capabilities?.video;
  if (settings === undefined || video === undefined) {
    return { ok: true };
  }
  const listed = (key: VideoSettingKey) => video.settings.includes(key);
  const next: LlmVideoSettings = {};

  if (listed("aspectRatio") && settings.aspectRatio !== undefined) {
    if (!video.aspectRatios.includes(settings.aspectRatio)) {
      return {
        ok: false,
        error: "Aspect ratio is not supported by this video model",
      };
    }
    next.aspectRatio = settings.aspectRatio;
  }
  if (listed("duration") && settings.duration !== undefined) {
    if (!durationsForRun(video, hasCameraPath).includes(settings.duration)) {
      return {
        ok: false,
        error: "Duration is not supported by this video model",
      };
    }
    next.duration = settings.duration;
  }
  if (listed("resolution") && settings.resolution !== undefined) {
    if (!video.resolutions.includes(settings.resolution)) {
      return {
        ok: false,
        error: "Resolution is not supported by this video model",
      };
    }
    next.resolution = settings.resolution;
  }
  if (listed("generateAudio") && settings.generateAudio !== undefined) {
    next.generateAudio = settings.generateAudio;
  }
  if (
    listed("promptExpansionMode") &&
    settings.promptExpansionMode !== undefined
  ) {
    if (!video.promptExpansionModes?.includes(settings.promptExpansionMode)) {
      return {
        ok: false,
        error: "Prompt expansion is not supported by this video model",
      };
    }
    next.promptExpansionMode = settings.promptExpansionMode;
  }
  if (listed("seed") && settings.seed !== undefined) {
    if (!(Number.isInteger(settings.seed) && settings.seed >= 0)) {
      return { ok: false, error: "Seed must be a non-negative integer" };
    }
    next.seed = settings.seed;
  }

  return Object.keys(next).length === 0
    ? { ok: true }
    : { ok: true, settings: next };
}
