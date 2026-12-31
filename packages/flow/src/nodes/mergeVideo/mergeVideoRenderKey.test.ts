import { describe, expect, test } from "bun:test";
import { fingerprintText } from "@/utils/fingerprintText";
import { mergeVideoRenderKey } from "./mergeVideoRenderKey";
import { readEditSequenceAudio } from "./readEditSequenceAudio";
import type {
  AudioMediaRef,
  EditSequenceAudio,
  EditSoundCue,
  SpeedPoint,
} from "./types";

const base = { seamless: true, loop: true, assetIds: ["a", "b", "c"] };

describe("mergeVideoRenderKey", () => {
  test("is stable for the same inputs and switches", () => {
    expect(mergeVideoRenderKey(base)).toBe(
      mergeVideoRenderKey({ ...base, assetIds: ["a", "b", "c"] })
    );
  });

  test("changes with every input that shapes the join", () => {
    const key = mergeVideoRenderKey(base);
    expect(mergeVideoRenderKey({ ...base, seamless: false })).not.toBe(key);
    expect(mergeVideoRenderKey({ ...base, loop: false })).not.toBe(key);
    expect(
      mergeVideoRenderKey({ ...base, assetIds: ["a", "c", "b"] })
    ).not.toBe(key);
    expect(mergeVideoRenderKey({ ...base, assetIds: ["a", "b"] })).not.toBe(
      key
    );
    expect(
      mergeVideoRenderKey({ ...base, assetIds: ["a", "b", "d"] })
    ).not.toBe(key);
  });
});

test("changing just one speed point's timing, speed or easing invalidates the render", () => {
  const point: SpeedPoint = { frame: 3, speed: 2, easing: "linear" };
  const key = (p: SpeedPoint) =>
    mergeVideoRenderKey({
      ...base,
      edits: [{ head: 0, tail: 0, points: [p] }],
    });
  expect(key(point)).not.toBe(key({ ...point, frame: 4 }));
  expect(key(point)).not.toBe(key({ ...point, speed: 1 }));
  expect(key(point)).not.toBe(key({ ...point, easing: "smooth" }));
});

test("mute and signed audio offset identify distinct rendered edits", () => {
  const edit = { head: 0, tail: 0, points: [] };
  const key = (audio: { audioMuted?: boolean; audioOffset?: number }) =>
    mergeVideoRenderKey({ ...base, edits: [{ ...edit, ...audio }] });
  expect(
    new Set([
      key({}),
      key({ audioMuted: true }),
      key({ audioOffset: -3 }),
      key({ audioOffset: 3 }),
    ]).size
  ).toBe(4);
});

const recording: AudioMediaRef = {
  kind: "audio",
  assetId: "recording",
  mime: "audio/wav",
  size: 4000,
  name: "Music.wav",
  durationMs: 2000,
};
const cue: EditSoundCue = {
  id: "effect",
  media: recording,
  startSeconds: 1,
  sourceStartSeconds: 0.25,
  durationSeconds: 1,
  fadeInSeconds: 0.1,
  fadeOutSeconds: 0.2,
};
const audio: EditSequenceAudio = {
  version: 1,
  soundtrack: { media: recording, muted: false },
  effects: [cue],
};
const editSettings = { ...base, edits: [{ head: 0, tail: 0, points: [] }] };

test("each cue edit independently invalidates the rendered sound", () => {
  const baseline = mergeVideoRenderKey({ ...editSettings, audio });
  const changes: Partial<EditSoundCue>[] = [
    { id: "replacement" },
    { startSeconds: 1.5 },
    { sourceStartSeconds: 0.5 },
    { durationSeconds: 0.75 },
    { fadeInSeconds: 0.25 },
    { fadeOutSeconds: 0.3 },
    { fadeInRamp: { elapsedSeconds: 0.1, durationSeconds: 0.2 } },
    { fadeOutRamp: { elapsedSeconds: 0.2, durationSeconds: 0.4 } },
  ];
  for (const change of changes) {
    expect(
      mergeVideoRenderKey({
        ...editSettings,
        audio: { ...audio, effects: [{ ...cue, ...change }] },
      })
    ).not.toBe(baseline);
  }
  expect(
    mergeVideoRenderKey({ ...editSettings, audio: { ...audio, effects: [] } })
  ).not.toBe(baseline);
});

test("complete cue media references participate in the render identity", () => {
  const baseline = mergeVideoRenderKey({ ...editSettings, audio });
  const changes: Partial<AudioMediaRef>[] = [
    { assetId: "different-recording" },
    { name: "Renamed.wav" },
    { mime: "audio/flac" },
    { size: 4001 },
    { durationMs: 2001 },
  ];
  for (const change of changes) {
    expect(
      mergeVideoRenderKey({
        ...editSettings,
        audio: {
          ...audio,
          effects: [{ ...cue, media: { ...recording, ...change } }],
        },
      })
    ).not.toBe(baseline);
  }
});

test("soundtrack selection, complete media reference, and independent mute change the key", () => {
  const baseline = mergeVideoRenderKey({ ...editSettings, audio });
  const soundtracks: EditSequenceAudio["soundtrack"][] = [
    null,
    { media: recording, muted: true },
    ...[
      { assetId: "another" },
      { name: "Another.wav" },
      { mime: "audio/flac" },
      { size: 4001 },
      { durationMs: 2001 },
    ].map((change) => ({ media: { ...recording, ...change }, muted: false })),
  ];
  for (const soundtrack of soundtracks) {
    expect(
      mergeVideoRenderKey({ ...editSettings, audio: { ...audio, soundtrack } })
    ).not.toBe(baseline);
  }
});

test("effect order and serialization preserve the intended saved identity", () => {
  const effects = [cue, { ...cue, id: "second", startSeconds: 2 }];
  const settings: EditSequenceAudio = { ...audio, effects };
  const baseline = mergeVideoRenderKey({ ...editSettings, audio: settings });
  expect(
    mergeVideoRenderKey({
      ...editSettings,
      audio: { ...settings, effects: [...effects].reverse() },
    })
  ).not.toBe(baseline);
  const serialized: unknown = JSON.parse(JSON.stringify(settings));
  const restored = readEditSequenceAudio(serialized);
  if (!restored.ok) {
    throw new Error(restored.error);
  }
  expect(mergeVideoRenderKey({ ...editSettings, audio: restored.audio })).toBe(
    baseline
  );
});

test("legacy Edit Video uses empty sequence audio and invalidates the earlier audio version", () => {
  expect(mergeVideoRenderKey(editSettings)).toBe(
    mergeVideoRenderKey({
      ...editSettings,
      audio: { version: 1, soundtrack: null, effects: [] },
    })
  );
  const earlier = fingerprintText(
    JSON.stringify({ ...editSettings, audioVersion: 1 })
  );
  expect(mergeVideoRenderKey(editSettings)).not.toBe(earlier);
});

test("ordinary Merge Video ignores editor audio and preserves its original key encoding", () => {
  const legacy = fingerprintText(
    '{"seamless":true,"loop":true,"assetIds":["a","b","c"]}'
  );
  expect(mergeVideoRenderKey(base)).toBe(legacy);
  expect(mergeVideoRenderKey({ ...base, audio })).toBe(legacy);
});
