import {
  SUNO_MUSIC_MODEL_REF,
  SUNO_SOUNDS_MODEL_REF,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import { isRecord } from "@/utils/isRecord";
import { readModelRef } from "./readModelRef";

export function audioDirectionKey(modelRef: string) {
  switch (modelRef) {
    case SUNO_MUSIC_MODEL_REF:
      return "sunoMusicStyle";
    case SUNO_SOUNDS_MODEL_REF:
      return "sunoSoundsDescription";
    default:
      return "userPrompt";
  }
}

export function readAudioDirection(
  data: Record<string, unknown>,
  modelRef: string
): string {
  const key = audioDirectionKey(modelRef);
  const value = data[key];
  if (typeof value === "string") {
    return value;
  }
  // The initial Suno build wrote the selected model's direction into User.
  return key !== "userPrompt" &&
    modelRef === readModelRef(data) &&
    typeof data.userPrompt === "string"
    ? data.userPrompt
    : "";
}

/** Lift the initial Suno build's known fields above an older writer's Settings patch. */
export function migrateSunoDrafts(data: Record<string, unknown>) {
  const patch: Record<string, unknown> = {};
  const modelRef = readModelRef(data);
  const directionKey = audioDirectionKey(modelRef);
  if (directionKey !== "userPrompt" && data[directionKey] === undefined) {
    patch[directionKey] = readAudioDirection(data, modelRef);
  }
  if (isRecord(data.settings)) {
    if (
      data.sunoMusicSettings === undefined &&
      isRecord(data.settings.sunoMusic)
    ) {
      patch.sunoMusicSettings = data.settings.sunoMusic;
    }
    if (
      data.sunoSoundsSettings === undefined &&
      isRecord(data.settings.sunoSounds)
    ) {
      patch.sunoSoundsSettings = data.settings.sunoSounds;
    }
  }
  return patch;
}
