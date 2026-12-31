import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import type {
  AudioMediaRef,
  EditSequenceAudio,
  EditSoundCue,
  ReadEditSequenceAudioResult,
} from "./types";

/** Normalize persisted audio without discarding malformed audible work. */
export function readEditSequenceAudio(
  value: unknown
): ReadEditSequenceAudioResult {
  if (value === undefined) {
    return { ok: true, audio: { version: 1, soundtrack: null, effects: [] } };
  }
  const fail = (error: string): ReadEditSequenceAudioResult => ({
    ok: false,
    error,
  });
  const nonnegative = (time: unknown): time is number =>
    typeof time === "number" && Number.isFinite(time) && time >= 0;
  const ramp = (raw: unknown) => {
    if (raw === undefined) {
      return undefined;
    }
    if (
      !(
        isRecord(raw) &&
        nonnegative(raw.elapsedSeconds) &&
        nonnegative(raw.durationSeconds)
      ) ||
      raw.elapsedSeconds >= raw.durationSeconds
    ) {
      return null;
    }
    return {
      elapsedSeconds: raw.elapsedSeconds,
      durationSeconds: raw.durationSeconds,
    };
  };
  const readMedia = (raw: unknown): AudioMediaRef | null => {
    const media = toMediaRef(raw);
    if (
      !media ||
      media.kind !== "audio" ||
      media.assetId.trim().length === 0 ||
      !Number.isFinite(media.size) ||
      media.size <= 0 ||
      !Number.isFinite(media.durationMs) ||
      media.durationMs <= 0
    ) {
      return null;
    }
    // toMediaRef can return its original input, including extra unknown data.
    return {
      kind: "audio",
      assetId: media.assetId,
      mime: media.mime,
      size: media.size,
      name: media.name,
      durationMs: media.durationMs,
    };
  };
  if (!isRecord(value)) {
    return fail("Sequence audio settings are invalid");
  }
  if (value.version !== 1) {
    return fail("Sequence audio version is unsupported");
  }
  let soundtrack: EditSequenceAudio["soundtrack"] = null;
  if (value.soundtrack !== null) {
    if (
      !isRecord(value.soundtrack) ||
      typeof value.soundtrack.muted !== "boolean"
    ) {
      return fail("Soundtrack settings are invalid");
    }
    const media = readMedia(value.soundtrack.media);
    if (!media) {
      return fail("Soundtrack recording is invalid");
    }
    soundtrack = { media, muted: value.soundtrack.muted };
  }
  if (!Array.isArray(value.effects)) {
    return fail("Sound effect settings are invalid");
  }
  const tracks: { id?: string; muted: boolean }[] = [];
  if (value.tracks !== undefined) {
    if (!(Array.isArray(value.tracks) && value.tracks.length)) {
      return fail("Audio tracks are invalid");
    }
    const trackIds = new Set<string>();
    for (const track of value.tracks) {
      if (!isRecord(track) || typeof track.muted !== "boolean") {
        return fail("Audio track settings are invalid");
      }
      const { id } = track;
      if (id !== undefined) {
        if (typeof id !== "string" || !id.trim() || trackIds.has(id)) {
          return fail("Audio track identity is invalid");
        }
        trackIds.add(id);
      }
      tracks.push({ ...(id && { id }), muted: track.muted });
    }
  }
  const effects: EditSoundCue[] = [];
  const ids = new Set<string>();
  for (const [index, cue] of value.effects.entries()) {
    if (
      !isRecord(cue) ||
      typeof cue.id !== "string" ||
      cue.id.trim().length === 0 ||
      ids.has(cue.id)
    ) {
      return fail(`Sound effect ${index + 1} settings are invalid`);
    }
    const media = readMedia(cue.media);
    if (!media) {
      return fail(`Sound effect ${index + 1} recording is invalid`);
    }
    if (
      (cue.track !== undefined &&
        (!(nonnegative(cue.track) && Number.isInteger(cue.track)) ||
          cue.track >= tracks.length)) ||
      (cue.muted !== undefined && typeof cue.muted !== "boolean") ||
      (cue.volume !== undefined && (!nonnegative(cue.volume) || cue.volume > 2))
    ) {
      return fail(`Audio clip ${index + 1} mix is invalid`);
    }
    if (
      !(
        nonnegative(cue.startSeconds) &&
        nonnegative(cue.sourceStartSeconds) &&
        nonnegative(cue.durationSeconds) &&
        nonnegative(cue.fadeInSeconds) &&
        nonnegative(cue.fadeOutSeconds)
      ) ||
      cue.durationSeconds === 0 ||
      cue.fadeInSeconds > cue.durationSeconds ||
      cue.fadeOutSeconds > cue.durationSeconds
    ) {
      return fail(`Sound effect ${index + 1} timing is invalid`);
    }
    const fadeInRamp = ramp(cue.fadeInRamp);
    const fadeOutRamp = ramp(cue.fadeOutRamp);
    if (
      fadeInRamp === null ||
      fadeOutRamp === null ||
      (fadeInRamp && !cue.fadeInSeconds) ||
      (fadeOutRamp && !cue.fadeOutSeconds)
    ) {
      return fail(`Sound effect ${index + 1} fade is invalid`);
    }
    ids.add(cue.id);
    effects.push({
      id: cue.id,
      ...(cue.track !== undefined && { track: cue.track }),
      ...(cue.muted !== undefined && { muted: cue.muted }),
      ...(cue.volume !== undefined && { volume: cue.volume }),
      media,
      startSeconds: cue.startSeconds,
      sourceStartSeconds: cue.sourceStartSeconds,
      durationSeconds: cue.durationSeconds,
      fadeInSeconds: cue.fadeInSeconds,
      fadeOutSeconds: cue.fadeOutSeconds,
      ...(fadeInRamp && { fadeInRamp }),
      ...(fadeOutRamp && { fadeOutRamp }),
    });
  }
  return {
    ok: true,
    audio: {
      version: 1,
      soundtrack,
      effects,
      ...(tracks.length && { tracks }),
    },
  };
}
