import {
  isSunoAudioModelRef,
  SUNO_MUSIC_MODEL_REF,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import type { planAudioSettings, readCardSetting } from "./headless.d";
import { readCameraPath } from "./nodes/cameraPath/readCameraPath";
import { readComposeData } from "./nodes/compose/readComposeData";
import { readImageTransitionData } from "./nodes/imageTransition/readImageTransitionData";
import { readLlmSettings } from "./nodes/llm/readLlmSettings";
import {
  sunoAudioSettings,
  sunoMusicIssues,
} from "./nodes/llm/settings/sunoAudioSettings";
import { readAudioDirection } from "./nodes/llm/sunoDrafts";
import { readClipEdit } from "./nodes/mergeVideo/readClipEdit";
import { readEditArrangement } from "./nodes/mergeVideo/readEditArrangement";
import { readEditSequenceAudio } from "./nodes/mergeVideo/readEditSequenceAudio";
import { readModelViewData } from "./nodes/modelView/readModelViewData";
import { readReplaceSetup } from "./nodes/replace/readReplaceSetup";
import { isRecord } from "./utils/isRecord";
export const audioSettings: typeof planAudioSettings = (
  model,
  data,
  fallback,
  wired
) => {
  if (!isSunoAudioModelRef(model.modelRef)) {
    return null;
  }
  const settings = readLlmSettings(
    data.settings,
    false,
    data.sunoMusicSettings,
    data.sunoSoundsSettings
  );
  return {
    prompt: wired
      ? fallback
      : readAudioDirection({ ...data, userPrompt: fallback }, model.modelRef),
    settings: sunoAudioSettings(model.modelRef, settings),
    issues:
      model.modelRef === SUNO_MUSIC_MODEL_REF
        ? sunoMusicIssues(settings, model.operations[0]).map((i) => i.message)
        : [],
  };
};
/** Validate the full candidate state. Only the requested persisted field is returned. */
export const cardSetting: typeof readCardSetting = (kind, key, data) => {
  const saved = (value: unknown) => ({ kind: "value" as const, value });
  const invalid = { kind: "invalid" as const };
  if (kind === "replace" && key === "setup") {
    const s = readReplaceSetup(data.setup);
    return s ? saved(s) : invalid;
  }
  if (kind === "editVideo") {
    if (key === "editTimeline") {
      if (data.editTimeline === null) {
        return saved(null);
      }
      const layout = readEditArrangement(data.editTimeline);
      return layout ? saved(layout) : invalid;
    }
    if (key === "editAudio") {
      const s = readEditSequenceAudio(data.editAudio);
      return s.ok ? saved(s.audio) : invalid;
    }
    if (key === "edits") {
      if (
        !isRecord(data.edits) ||
        Object.entries(data.edits).some(([id, v]) => !(id && isRecord(v)))
      ) {
        return invalid;
      }
      return saved(
        Object.fromEntries(
          Object.entries(data.edits).map(([id, v]) => [id, readClipEdit(v)])
        )
      );
    }
  }
  if (kind === "compose") {
    const fields = readComposeData(data).fields;
    if (!fields) {
      return invalid;
    }
    return Object.hasOwn(fields, key)
      ? saved(Reflect.get(fields, key))
      : invalid;
  }
  if (kind === "cameraPath" && (key === "keyframes" || key === "duration")) {
    const path = readCameraPath(data);
    return path ? saved(path[key]) : invalid;
  }
  if (
    (kind === "object3d" || kind === "modelView") &&
    (key === "view" || key === "look")
  ) {
    return saved(readModelViewData(data)[key]);
  }
  if (kind === "imageTransition" && key === "scene") {
    const s = readImageTransitionData(data);
    return s.sceneUnreadable ? invalid : saved(s.scene);
  }
  if (
    kind === "llmAudio" &&
    (key === "sunoMusicSettings" || key === "sunoSoundsSettings")
  ) {
    const state = readLlmSettings(
      {},
      false,
      data.sunoMusicSettings,
      data.sunoSoundsSettings
    );
    const v = key === "sunoMusicSettings" ? state.sunoMusic : state.sunoSounds;
    const supplied = data[key];
    return isRecord(supplied) &&
      v &&
      Object.keys(supplied).every((k) => Object.hasOwn(v, k))
      ? saved(v)
      : invalid;
  }
  return { kind: "generic" };
};
