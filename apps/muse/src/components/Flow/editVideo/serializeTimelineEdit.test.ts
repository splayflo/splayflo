import { expect, test } from "bun:test";
import type { EditSequenceAudio } from "@splayflo/flow";
import { applyTimelineEdit } from "./applyTimelineEdit";
import { buildTimelineModel } from "./buildTimelineModel";
import { resolveVideoTracks } from "./resolveVideoTracks";
import { serializeTimelineEdit } from "./serializeTimelineEdit";

const plan = resolveVideoTracks([[{ clip: 0, frame: 0, speed: 1 }]], ["a"], []);
const audio: EditSequenceAudio = {
  version: 1,
  soundtrack: null,
  effects: [
    {
      id: "sample",
      startSeconds: 0.057,
      durationSeconds: 0.543,
      sourceStartSeconds: 0.021,
      fadeInSeconds: 0.2,
      fadeOutSeconds: 0.2,
      media: {
        kind: "audio",
        assetId: "a",
        durationMs: 2000,
        size: 10,
        name: "Voice",
        mime: "audio/wav",
      },
    },
  ],
};
const model = buildTimelineModel(plan, audio, 24);
test("an unrelated edit keeps the saved in/out points when a replacement is temporarily too short", () => {
  const pictures = (size: number) => [
    Array.from({ length: size }, (_, frame) => ({ clip: 0, frame, speed: 1 })),
  ];
  const saved = {
    ...plan.layout,
    tracks: [
      {
        ...plan.layout.tracks[0],
        clips: [{ ...plan.layout.tracks[0].clips[0], offset: 7, length: 8 }],
      },
    ],
  };
  const limited = resolveVideoTracks(pictures(5), ["a"], [], saved);
  const base = buildTimelineModel(limited, audio, 24);
  expect(base.video[0].clips[0]).toMatchObject({ offset: 4, length: 1 });
  const edited = applyTimelineEdit(
    base.video,
    { type: "addTrack", newId: "v2" },
    true
  );
  const change = serializeTimelineEdit(
    "video",
    edited,
    "Add",
    ["a"],
    audio,
    24,
    limited.limits
  );
  if (change.kind !== "arrangement" || !change.layout) {
    throw new Error("Missing saved layout");
  }
  const restored = resolveVideoTracks(pictures(15), ["a"], [], change.layout);
  expect(restored.layout.tracks).toHaveLength(2);
  expect(restored.layout.tracks[0].clips[0]).toMatchObject({
    offset: 7,
    length: 8,
  });
  const withInput = resolveVideoTracks(
    [...pictures(5), ...pictures(8)],
    ["a", "new"],
    [],
    saved
  );
  expect(withInput.layout.tracks[0].clips[1].start).toBe(8);
  const longer = resolveVideoTracks(pictures(13), ["a"], [], saved);
  const trimmed = applyTimelineEdit(
    buildTimelineModel(longer, audio, 24).video,
    { type: "trim", id: "source-a", edge: "end", frame: 3 },
    true
  );
  const deliberate = serializeTimelineEdit(
    "video",
    trimmed,
    "Trim",
    ["a"],
    audio,
    24,
    longer.limits
  );
  expect(deliberate).toMatchObject({
    layout: { tracks: [{ clips: [{ offset: 7, length: 3 }] }] },
  });
});
test("writing a picture edit leaves normalized transient fields and audio out of the arrangement", () => {
  expect(
    serializeTimelineEdit("video", model.video, "Cut", ["a"], audio, 24)
  ).toEqual({
    kind: "arrangement",
    label: "Cut",
    layout: { ...plan.layout, fps: 24 },
  });
});
test("an audio lane edit preserves sub-frame source timing and audible levels without rewriting video", () => {
  const change = serializeTimelineEdit(
    "audio",
    [{ ...model.audio[0], muted: true }],
    "Mute",
    ["a"],
    audio,
    24
  );
  expect(change).toMatchObject({
    kind: "audio",
    label: "Mute",
    audio: {
      tracks: [{ muted: true }],
      soundtrack: null,
      effects: [{ ...audio.effects[0], track: 0, muted: false, volume: 1 }],
    },
  });
  if (change.kind === "audio") {
    expect(buildTimelineModel(plan, change.audio, 24).audio[0].clips).toEqual(
      model.audio[0].clips
    );
  }
});
