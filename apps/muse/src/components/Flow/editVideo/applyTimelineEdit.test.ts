import { expect, test } from "bun:test";
import { applyTimelineEdit } from "./applyTimelineEdit";
import type { TimelineClip, TimelineLane } from "./types";

const item = (
  id: string,
  start: number,
  length = 10
): Extract<TimelineClip, { edgeId: string }> => ({
  id,
  edgeId: id,
  start,
  length,
  offset: 0,
  available: 20,
  volume: 1,
  speed: 1,
  x: 0.5,
  y: 0.5,
  scale: 1,
  opacity: 1,
  muted: false,
});
const lanes: TimelineLane[] = [
  {
    id: "main",
    hidden: false,
    muted: false,
    clips: [item("a", 0), item("b", 10), item("c", 20)],
  },
  { id: "overlay", hidden: false, muted: true, clips: [item("d", 8)] },
];
test("ripple trims anchor the edited head, close or open the tail, and leave the other track alone", () => {
  const head = applyTimelineEdit(
    lanes,
    { type: "trim", edge: "start", id: "b", frame: 13 },
    true
  );
  expect(head[0].clips[1]).toMatchObject({ start: 10, offset: 3, length: 7 });
  expect(head[0].clips[2].start).toBe(17);
  expect(head[1]).toBe(lanes[1]);
  const undoHead = applyTimelineEdit(
    head,
    { type: "trim", edge: "start", id: "b", frame: -60 },
    true
  );
  expect(undoHead).toEqual(lanes);
  const tail = applyTimelineEdit(
    lanes,
    { type: "trim", edge: "end", id: "b", frame: 35 },
    true
  );
  expect(tail[0].clips[1].length).toBe(20);
  expect(tail[0].clips[2].start).toBe(30);
  expect(
    applyTimelineEdit(
      lanes,
      { type: "trim", edge: "end", id: "b", frame: 35 },
      false
    )
  ).toBe(lanes);
  expect(
    applyTimelineEdit(
      lanes,
      { type: "trim", edge: "start", id: "b", frame: 35 },
      false
    )[0].clips[1]
  ).toMatchObject({ length: 1, start: 19, offset: 9 });
});
test("split and trim use the source clock at fractional speed and preserve layer settings", () => {
  const slow = applyTimelineEdit(
    lanes,
    { type: "speed", id: "a", speed: 0.5 },
    true
  );
  const split = applyTimelineEdit(
    slow,
    { type: "split", id: "a", frame: 7, newId: "right", fps: 24 },
    true
  );
  expect(split[0].clips[0].length).toBe(7);
  expect(split[0].clips[1]).toEqual({
    ...item("a", 7, 13),
    id: "right",
    speed: 0.5,
    offset: 3.5,
  });
  expect(split[0].clips[2].start).toBe(20);
  expect(
    applyTimelineEdit(
      split,
      { type: "split", id: "a", frame: 7, newId: "empty", fps: 24 },
      true
    )
  ).toBe(split);
  expect(
    applyTimelineEdit(
      split,
      { type: "trim", edge: "start", id: "right", frame: 9 },
      false
    )[0].clips[1].offset
  ).toBe(4.5);
  expect(
    applyTimelineEdit(lanes, { type: "speed", id: "a", speed: 0.5 }, false)
  ).toBe(lanes);
});
test("odd cuts keep the same source range through speed changes, trims and splits", () => {
  const cut = applyTimelineEdit(
    lanes,
    { type: "trim", id: "a", edge: "end", frame: 9 },
    true
  );
  const fast = applyTimelineEdit(
    cut,
    { type: "speed", id: "a", speed: 2 },
    true
  );
  expect(fast[0].clips[0]).toMatchObject({ length: 5, tailTrim: 1 });
  const original = applyTimelineEdit(
    fast,
    { type: "speed", id: "a", speed: 1 },
    true
  );
  expect(original[0].clips.map((clip) => [clip.start, clip.length])).toEqual([
    [0, 9],
    [9, 10],
    [19, 10],
  ]);
  const split = applyTimelineEdit(
    fast,
    { type: "split", id: "a", frame: 3, newId: "rest", fps: 24 },
    true
  );
  const left = applyTimelineEdit(
    split,
    { type: "speed", id: "a", speed: 1 },
    true
  );
  const both = applyTimelineEdit(
    left,
    { type: "speed", id: "rest", speed: 1 },
    true
  );
  expect(
    both[0].clips
      .slice(0, 2)
      .map((clip) => [clip.start, clip.offset, clip.length])
  ).toEqual([
    [0, 0, 6],
    [6, 6, 3],
  ]);
  const head = applyTimelineEdit(
    fast,
    { type: "trim", id: "a", edge: "start", frame: 1 },
    true
  );
  expect(
    applyTimelineEdit(head, { type: "speed", id: "a", speed: 1.5 }, true)[0]
      .clips[0]
  ).toMatchObject({ offset: 2, length: 5, tailTrim: 0.5 });
  const end = applyTimelineEdit(
    fast,
    { type: "trim", id: "a", edge: "end", frame: 4 },
    true
  );
  expect(
    applyTimelineEdit(end, { type: "speed", id: "a", speed: 1 }, true)[0]
      .clips[0].length
  ).toBe(8);
});
test("ripple movement reorders, transfers, and deletes without overwriting neighboring clips", () => {
  const moved = applyTimelineEdit(
    lanes,
    { type: "move", index: 0, start: 10, id: "a" },
    true
  );
  expect(moved[0].clips.map((c) => [c.id, c.start])).toEqual([
    ["b", 0],
    ["a", 10],
    ["c", 20],
  ]);
  const up = applyTimelineEdit(
    lanes,
    { type: "move", index: 1, start: 8, id: "b" },
    true
  );
  expect(up[1].clips.map((c) => [c.id, c.start])).toEqual([
    ["b", 8],
    ["d", 18],
  ]);
  expect(up[0].clips.map((c) => c.start)).toEqual([0, 10]);
  for (const ripple of [true, false]) {
    const deleted = applyTimelineEdit(
      lanes,
      { type: "delete", id: "a" },
      ripple
    );
    expect(deleted[0].clips.map((c) => c.start)).toEqual(
      ripple ? [0, 10] : [10, 20]
    );
    expect(deleted[1]).toBe(lanes[1]);
  }
});
test("free placement fits gaps and never shifts other clips or overwrites media", () => {
  const moved = applyTimelineEdit(
    lanes,
    { type: "move", index: 1, start: 4, id: "a" },
    false
  );
  expect(moved[1].clips.map((c) => [c.id, c.start])).toEqual([
    ["d", 8],
    ["a", 18],
  ]);
  expect(moved[0].clips[0].start).toBe(10);
  const filled = applyTimelineEdit(
    moved,
    { type: "insert", index: 0, clip: item("new", 4, 6) },
    false
  );
  expect(filled[0].clips.map((c) => c.start)).toEqual([4, 10, 20]);
  expect(
    applyTimelineEdit(
      lanes,
      { type: "insert", index: 0, clip: item("a", 0) },
      true
    )
  ).toBe(lanes);
});
test("a recording split preserves the excerpt and external fades, gain, and per-clip mute", () => {
  const audio: TimelineClip = {
    id: "audio",
    media: {
      kind: "audio",
      assetId: "voice",
      size: 5,
      mime: "audio/wav",
      name: "voice",
      durationMs: 2500,
    },
    start: 5,
    offset: 7,
    length: 25,
    speed: 1,
    available: 60,
    volume: 0.6,
    muted: true,
    fadeIn: 5,
    fadeOut: 8,
  };
  const track = [{ id: "voice", hidden: false, muted: false, clips: [audio] }];
  const cut = applyTimelineEdit(
    track,
    { type: "split", id: audio.id, newId: "second", frame: 20, fps: 24 },
    false
  );
  expect(cut[0].clips).toEqual([
    { ...audio, length: 15, fadeOut: 0 },
    { ...audio, id: "second", start: 20, offset: 22, length: 10, fadeIn: 0 },
  ]);
  const shorter = applyTimelineEdit(
    cut,
    { type: "trim", edge: "end", id: "second", frame: 23 },
    false
  );
  expect(shorter[0].clips[1]).toMatchObject({ fadeOut: 3, length: 3 });
  const inside = applyTimelineEdit(
    [{ ...lanes[0], clips: [audio] }],
    { type: "split", id: audio.id, newId: "tail", frame: 7, fps: 24 },
    true
  );
  expect(inside[0].clips[1]).toMatchObject({
    fadeIn: 3,
    fadeInRamp: { elapsedSeconds: 2 / 24 },
  });
  const changed = applyTimelineEdit(
    inside,
    { type: "set", id: "tail", property: "fadeIn", value: 1 },
    true
  );
  const tail = changed[0].clips[1];
  if (!("media" in tail)) {
    throw new Error("Missing audio");
  }
  expect(tail.fadeIn).toBe(1);
  expect(tail.fadeInRamp).toBeUndefined();
  expect(tail.fadeOut).toBe(8);
});
test("only empty surplus lanes can be removed and lane audio is independent of visibility", () => {
  const more = applyTimelineEdit(
    lanes,
    { type: "addTrack", newId: "extra" },
    false
  );
  expect(
    applyTimelineEdit(more, { type: "addTrack", newId: "extra" }, false)
  ).toBe(more);
  expect(
    applyTimelineEdit(more, { type: "removeTrack", index: 2 }, false)
  ).toEqual(lanes);
  expect(
    applyTimelineEdit(lanes, { type: "removeTrack", index: 1 }, false)
  ).toBe(lanes);
  const hidden = applyTimelineEdit(
    lanes,
    { type: "hideTrack", index: 0 },
    false
  );
  expect(hidden[0]).toMatchObject({ hidden: true, muted: false });
  const muted = applyTimelineEdit(
    hidden,
    { type: "muteTrack", index: 0 },
    false
  );
  expect(muted[0]).toMatchObject({ hidden: true, muted: true });
  const loud = applyTimelineEdit(
    muted,
    { type: "set", id: "a", property: "volume", value: 5 },
    false
  );
  expect(loud[0].clips[0].volume).toBe(2);
  expect(
    applyTimelineEdit(loud, { type: "mute", id: "a" }, false)[0].clips[0].muted
  ).toBe(true);
});
test("position changes both axes in one edit and preserves the clip's timing and track", () => {
  const result = applyTimelineEdit(
    lanes,
    { type: "position", id: "b", x: 1.2, y: 0.31 },
    true
  );
  expect(result[0].clips[1]).toEqual({ ...lanes[0].clips[1], x: 1, y: 0.31 });
  expect(result[0].clips[2]).toBe(lanes[0].clips[2]);
  expect(result[1]).toBe(lanes[1]);
});
