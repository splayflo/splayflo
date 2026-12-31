import { expect, test } from "bun:test";
import { snapTimelineFrame } from "./snapTimelineFrame";
import type { SelectedClip, TimelineModel } from "./types";

const selected: SelectedClip = {
  kind: "video",
  id: "a",
  index: 0,
  clip: {
    id: "a",
    edgeId: "v",
    available: 40,
    length: 10,
    start: 10,
    offset: 0,
    volume: 1,
    speed: 1,
    muted: false,
    x: 0.5,
    y: 0.5,
    opacity: 1,
    scale: 1,
  },
};
const tracks: TimelineModel = {
  video: [
    {
      muted: false,
      id: "main",
      hidden: false,
      clips: [selected.clip, { ...selected.clip, id: "b", start: 40 }],
    },
  ],
  audio: [],
};
test("move matches a neighboring cut with either side, trim matches only the dragged edge and snapping can be bypassed", () => {
  const at = (frame: number, trim = false, tolerance = 2) =>
    snapTimelineFrame(
      frame,
      selected,
      trim ? "start" : undefined,
      tracks,
      25,
      tolerance
    );
  expect(at(1)).toBe(0);
  expect(at(29)).toBe(30);
  expect(at(29, true)).toBe(29);
  expect(at(41)).toBe(40);
  expect(at(24, true)).toBe(25);
  expect(at(11)).toBe(11);
  expect(at(41, false, 0)).toBe(41);
});
