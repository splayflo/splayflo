import { isRecord } from "@/utils/isRecord";
import type { LlmModalitySettings, LlmTextSettings } from "./types";

export function readLlmSettings(
  raw: unknown,
  usesImageResolutionKey = false,
  sunoMusicSettings?: unknown,
  sunoSoundsSettings?: unknown
): LlmModalitySettings {
  const value = isRecord(raw) ? raw : {};
  const settings: LlmModalitySettings = {};
  if (isRecord(value.text)) {
    const text: LlmTextSettings = {};
    if (typeof value.text.temperature === "number") {
      text.temperature = value.text.temperature;
      text.topP = typeof value.text.topP === "number" ? value.text.topP : 1;
      text.frequencyPenalty =
        typeof value.text.frequencyPenalty === "number"
          ? value.text.frequencyPenalty
          : 0;
      text.presencePenalty =
        typeof value.text.presencePenalty === "number"
          ? value.text.presencePenalty
          : 0;
    }
    if (typeof value.text.effort === "string") {
      text.effort = value.text.effort;
    }
    if (Object.keys(text).length > 0) {
      settings.text = text;
    }
  }
  if (isRecord(value.image)) {
    // Older canvases called imageSize resolution. Reviewed operations
    // that declare resolution use that same spelling for a distinct tier.
    const savedResolution =
      typeof value.image.resolution === "string"
        ? value.image.resolution
        : undefined;
    const imageSize =
      typeof value.image.imageSize === "string"
        ? value.image.imageSize
        : usesImageResolutionKey
          ? undefined
          : savedResolution;
    settings.image = {
      ...(typeof value.image.aspectRatio === "string"
        ? { aspectRatio: value.image.aspectRatio }
        : {}),
      ...(typeof value.image.background === "string"
        ? { background: value.image.background }
        : {}),
      ...(imageSize === undefined ? {} : { imageSize }),
      ...(usesImageResolutionKey && savedResolution !== undefined
        ? { resolution: savedResolution }
        : {}),
      ...(typeof value.image.imageResolution === "string"
        ? { imageResolution: value.image.imageResolution }
        : {}),
      ...(typeof value.image.quality === "string"
        ? { quality: value.image.quality }
        : {}),
      ...(typeof value.image.outputFormat === "string"
        ? { outputFormat: value.image.outputFormat }
        : {}),
      ...(typeof value.image.expandPrompt === "boolean"
        ? { expandPrompt: value.image.expandPrompt }
        : {}),
      ...(typeof value.image.seed === "number"
        ? { seed: value.image.seed }
        : {}),
    };
  }
  if (isRecord(value.video)) {
    settings.video = {
      ...(typeof value.video.duration === "number"
        ? { duration: value.video.duration }
        : {}),
      ...(typeof value.video.resolution === "string"
        ? { resolution: value.video.resolution }
        : {}),
      ...(typeof value.video.aspectRatio === "string"
        ? { aspectRatio: value.video.aspectRatio }
        : {}),
      ...(typeof value.video.promptExpansionMode === "string"
        ? { promptExpansionMode: value.video.promptExpansionMode }
        : {}),
      ...(typeof value.video.generateAudio === "boolean"
        ? { generateAudio: value.video.generateAudio }
        : {}),
      ...(typeof value.video.framesBetween === "number"
        ? { framesBetween: value.video.framesBetween }
        : {}),
      ...(typeof value.video.loop === "boolean"
        ? { loop: value.video.loop }
        : {}),
      ...(typeof value.video.seed === "number"
        ? { seed: value.video.seed }
        : {}),
    };
  }
  if (isRecord(value.audio)) {
    settings.audio = {
      ...(typeof value.audio.duration === "number"
        ? { duration: value.audio.duration }
        : {}),
      ...(typeof value.audio.promptInfluence === "number"
        ? { promptInfluence: value.audio.promptInfluence }
        : {}),
      ...(typeof value.audio.loop === "boolean"
        ? { loop: value.audio.loop }
        : {}),
    };
  }
  const music = sunoMusicSettings ?? value.sunoMusic;
  const sounds = sunoSoundsSettings ?? value.sunoSounds;
  if (isRecord(music)) {
    const { title, instrumental, lyrics, duration } = music;
    settings.sunoMusic = {
      ...(typeof title === "string" ? { title } : {}),
      ...(typeof instrumental === "boolean" ? { instrumental } : {}),
      ...(typeof lyrics === "string" ? { lyrics } : {}),
      ...(typeof duration === "number" ? { duration } : {}),
    };
  }
  if (isRecord(sounds) && typeof sounds.loop === "boolean") {
    settings.sunoSounds = { loop: sounds.loop };
  }
  return settings;
}
