import { expect, test } from "bun:test";
import { readEditSequenceAudio } from "./readEditSequenceAudio";
import type { AudioMediaRef, EditSequenceAudio, EditSoundCue } from "./types";

const media: AudioMediaRef = {
  kind: "audio",
  assetId: "recording",
  mime: "audio/wav",
  size: 4800,
  name: "Launch.wav",
  durationMs: 2000,
};
const cue: EditSoundCue = {
  id: "launch",
  media,
  startSeconds: 1,
  sourceStartSeconds: 0.25,
  durationSeconds: 0.75,
  fadeInSeconds: 0.1,
  fadeOutSeconds: 0.2,
};
const settings: EditSequenceAudio = {
  version: 1,
  soundtrack: { media, muted: false },
  effects: [cue],
};

test("track assignments, gain and mute are validated before they reach the mix", () => {
  const audio = {
    ...settings,
    tracks: [
      { id: "voice", muted: true },
      { id: "music", muted: false },
    ],
    effects: [{ ...cue, track: 1, muted: false, volume: 0.6 }],
  };
  expect(readEditSequenceAudio(audio)).toEqual({ ok: true, audio });
  for (const id of ["voice", " ", 42]) {
    expect(
      readEditSequenceAudio({
        ...audio,
        tracks: [audio.tracks[0], { id, muted: false }],
      }).ok
    ).toBe(false);
  }
  for (const patch of [
    { track: 2 },
    { track: -1 },
    { track: 0.5 },
    { volume: Number.POSITIVE_INFINITY },
    { volume: -1 },
    { muted: 0 },
  ]) {
    expect(
      readEditSequenceAudio({ ...audio, effects: [{ ...cue, ...patch }] }).ok
    ).toBe(false);
  }
  expect(
    readEditSequenceAudio({ ...audio, tracks: [{ muted: "yes" }] }).ok
  ).toBe(false);
});

test("legacy missing sequence audio defaults to a fresh empty recording set", () => {
  const first = readEditSequenceAudio(undefined);
  const second = readEditSequenceAudio(undefined);
  expect(first).toEqual({
    ok: true,
    audio: { version: 1, soundtrack: null, effects: [] },
  });
  if (!(first.ok && second.ok)) {
    throw new Error("Expected legacy defaults");
  }
  expect(first.audio).not.toBe(second.audio);
  expect(first.audio.effects).not.toBe(second.audio.effects);
});

test("partial fades round-trip independently while invalid ramp limits are refused", () => {
  const ramp = { elapsedSeconds: 0.5, durationSeconds: 1.5 };
  const audio = {
    ...settings,
    effects: [{ ...cue, fadeInRamp: ramp, fadeOutRamp: ramp }],
  };
  const saved = readEditSequenceAudio(audio);
  expect(saved).toEqual({ ok: true, audio });
  if (saved.ok) {
    expect(saved.audio.effects[0].fadeInRamp).not.toBe(ramp);
  }
  for (const value of [
    null,
    {},
    false,
    { ...ramp, elapsedSeconds: -1 },
    { ...ramp, durationSeconds: 0.5 },
    { ...ramp, durationSeconds: Number.POSITIVE_INFINITY },
  ]) {
    for (const field of ["fadeInRamp", "fadeOutRamp"]) {
      expect(
        readEditSequenceAudio({
          ...settings,
          effects: [{ ...cue, [field]: value }],
        }).ok
      ).toBe(false);
    }
  }
});

test("valid settings round-trip and normalize every nested object without aliasing input", () => {
  const input = {
    ...settings,
    extra: "discard",
    soundtrack: {
      media: { ...media, extra: { local: true } },
      muted: false,
      extra: "discard",
    },
    effects: [{ ...cue, media: { ...media }, extra: "discard" }],
  };
  const result = readEditSequenceAudio(input);
  expect(result).toEqual({ ok: true, audio: settings });
  if (!result.ok) {
    throw new Error(result.error);
  }
  expect(result.audio).not.toBe(input);
  expect(result.audio.soundtrack).not.toBe(input.soundtrack);
  expect(result.audio.soundtrack?.media).not.toBe(input.soundtrack.media);
  expect(result.audio.effects).not.toBe(input.effects);
  expect(result.audio.effects[0]).not.toBe(input.effects[0]);
  expect(result.audio.effects[0]?.media).not.toBe(input.effects[0]?.media);
  input.soundtrack.media.name = "Changed externally";
  if (input.effects[0]) {
    input.effects[0].durationSeconds = 100;
  }
  expect(result.audio).toEqual(settings);
  const saved: unknown = JSON.parse(JSON.stringify(result.audio));
  expect(readEditSequenceAudio(saved)).toEqual(result);
});

test("present malformed or unsupported sequence audio is refused", () => {
  for (const value of [
    null,
    [],
    {},
    { version: 2, soundtrack: null, effects: [] },
  ]) {
    expect(readEditSequenceAudio(value).ok).toBe(false);
  }
});

test("soundtrack requires an audio reference and explicit boolean mute, even when muted", () => {
  for (const soundtrack of [
    undefined,
    {},
    { media },
    { media, muted: "false" },
    {
      media: { ...media, kind: "video", width: 320, height: 240 },
      muted: false,
    },
    { media: { ...media, assetId: "" }, muted: true },
  ]) {
    expect(readEditSequenceAudio({ ...settings, soundtrack }).ok).toBe(false);
  }
  expect(
    readEditSequenceAudio({ ...settings, soundtrack: { media, muted: true } })
  ).toEqual({
    ok: true,
    audio: { ...settings, soundtrack: { media, muted: true } },
  });
});

test("nested audio media needs a nonempty asset and finite positive byte count and duration", () => {
  for (const patch of [
    { assetId: "" },
    { assetId: "   " },
    { size: 0 },
    { size: -1 },
    { size: Number.NaN },
    { size: Number.POSITIVE_INFINITY },
    { durationMs: 0 },
    { durationMs: -1 },
    { durationMs: Number.NaN },
    { durationMs: Number.POSITIVE_INFINITY },
  ]) {
    const invalidMedia = { ...media, ...patch };
    expect(
      readEditSequenceAudio({
        ...settings,
        soundtrack: { media: invalidMedia, muted: true },
      }).ok
    ).toBe(false);
    expect(
      readEditSequenceAudio({
        ...settings,
        effects: [{ ...cue, media: invalidMedia }],
      }).ok
    ).toBe(false);
  }
});

test("every cue field is required and times must be finite, nonnegative, and bounded", () => {
  const patches = [
    { id: "" },
    { id: " " },
    { media: { ...media, kind: "image", width: 1, height: 1 } },
    { startSeconds: -1 },
    { startSeconds: Number.NaN },
    { sourceStartSeconds: -1 },
    { sourceStartSeconds: Number.POSITIVE_INFINITY },
    { durationSeconds: 0 },
    { durationSeconds: -1 },
    { durationSeconds: Number.NaN },
    { fadeInSeconds: -1 },
    { fadeInSeconds: 1 },
    { fadeInSeconds: Number.NaN },
    { fadeOutSeconds: -1 },
    { fadeOutSeconds: 1 },
    { fadeOutSeconds: Number.POSITIVE_INFINITY },
  ];
  for (const patch of patches) {
    const result = readEditSequenceAudio({
      ...settings,
      effects: [{ ...cue, ...patch }],
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Invalid cue was accepted");
    }
    expect(result.error.length).toBeGreaterThan(0);
  }
  for (const field of Object.keys(cue)) {
    const incomplete: Record<string, unknown> = { ...cue };
    Reflect.deleteProperty(incomplete, field);
    expect(
      readEditSequenceAudio({ ...settings, effects: [incomplete] }).ok
    ).toBe(false);
  }
});

test("duplicate IDs or malformed effect collections block instead of dropping audible work", () => {
  for (const effects of [
    undefined,
    null,
    {},
    [cue, cue],
    [cue, null],
    [cue, { ...cue, id: "other", media: {} }],
  ]) {
    expect(readEditSequenceAudio({ ...settings, effects }).ok).toBe(false);
  }
  const effects = [
    { ...cue, fadeInSeconds: 0.75, fadeOutSeconds: 0.75 },
    { ...cue, id: "second", startSeconds: 999 },
  ];
  expect(
    readEditSequenceAudio({ version: 1, soundtrack: null, effects })
  ).toEqual({ ok: true, audio: { version: 1, soundtrack: null, effects } });
});
