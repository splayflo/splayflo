import { expect, test } from "bun:test";
import type { AudioMediaRef, EditSoundCue } from "@splayflo/flow";
import { buildTimelineModel } from "./buildTimelineModel";
import { resolveVideoTracks } from "./resolveVideoTracks";

const media: AudioMediaRef = {
  kind: "audio",
  assetId: "a",
  durationMs: 2000,
  size: 10,
  name: "Voice",
  mime: "audio/wav",
};
const plan = resolveVideoTracks([[{ clip: 0, frame: 0, speed: 1 }]], ["a"], []);
const cue: EditSoundCue = {
  id: "soundtrack",
  media,
  startSeconds: 0.25,
  durationSeconds: 0.5,
  sourceStartSeconds: 0.125,
  fadeInSeconds: 0,
  fadeOutSeconds: 0,
};
test("opening a legacy soundtrack with overlapping cues packs them into separate lanes without losing offsets or bed mute", () => {
  const audio = {
    version: 1,
    soundtrack: { media, muted: true },
    effects: [
      cue,
      { ...cue, id: "overlap", startSeconds: 0.5 },
      { ...cue, id: "fits", startSeconds: 0.75 },
    ],
  } satisfies Parameters<typeof buildTimelineModel>[1];
  const before = JSON.stringify(audio);
  const result = buildTimelineModel(plan, audio, 24);
  expect(result.audio.map((lane) => lane.clips.map((c) => c.id))).toEqual([
    ["soundtrack-"],
    ["soundtrack", "fits"],
    ["overlap"],
  ]);
  expect(result.audio[0].clips[0]).toMatchObject({ muted: true, length: 48 });
  expect(result.audio[1].clips[0]).toMatchObject({
    offset: 3,
    start: 6,
    length: 12,
    available: 48,
  });
  expect(result.video[0].clips[0]).toMatchObject({ available: 1, edgeId: "a" });
  expect(JSON.stringify(audio)).toBe(before);
});
test("empty, muted, and explicitly assigned tracks keep their position", () => {
  const result = buildTimelineModel(
    plan,
    {
      version: 1,
      soundtrack: null,
      tracks: [{ muted: true }, { muted: false }, { muted: true }],
      effects: [{ ...cue, track: 2 }],
    },
    24
  );
  expect(result.audio.map((lane) => [lane.muted, lane.clips.length])).toEqual([
    [true, 0],
    [false, 0],
    [true, 1],
  ]);
});
