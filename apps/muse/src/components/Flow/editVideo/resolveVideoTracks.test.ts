import { expect, test } from "bun:test";
import { resolveVideoTracks } from "./resolveVideoTracks";

const pictures = (...sizes: number[]) =>
  sizes.map((size, clip) =>
    Array.from({ length: size }, (_, frame) => ({ frame, clip, speed: 1 }))
  );
test("only required sources with no output block a cut, including newly connected clips", () => {
  const saved = resolveVideoTracks(pictures(12, 1), ["a", "b"], []).layout;
  const missing = pictures(12, 0);
  expect(resolveVideoTracks(missing, ["a", "b"], []).emptySource).toBe(1);
  expect(resolveVideoTracks(missing, ["a", "b"], [], saved).emptySource).toBe(
    1
  );
  const removed = resolveVideoTracks(missing, ["a", "b"], [], {
    ...saved,
    tracks: saved.tracks.map((lane) => ({
      ...lane,
      clips: lane.clips.filter((clip) => clip.edgeId === "a"),
    })),
  });
  expect(removed.emptySource).toBeUndefined();
  expect(removed.length).toBe(12);
  expect(
    resolveVideoTracks(pictures(12, 0, 0), ["a", "b", "c"], [], removed.layout)
      .emptySource
  ).toBe(2);
});
test("a fresh timeline keeps wire order and a saved timeline keeps placed IDs through reorders, detach and append", () => {
  const full = resolveVideoTracks(
    pictures(12, 8),
    ["a", "b"],
    [{ head: 0, tail: 0, points: [], audioMuted: true }]
  );
  const [a, b] = full.layout.tracks[0].clips;
  expect(a.muted).toBe(true);
  expect(b.start).toBe(12);
  const cut = {
    ...full.layout,
    tracks: [
      { muted: true, hidden: false, clips: [b] },
      { hidden: true, muted: false, clips: [{ ...a, start: 3 }] },
    ],
  };
  const moved = resolveVideoTracks(
    pictures(8, 12, 6),
    ["b", "a", "c"],
    [],
    cut
  );
  expect(moved.index.get("b")).toBe(0);
  expect(moved.layout.tracks[0].clips[0]).toEqual(b);
  expect(moved.layout.tracks[0].clips[1]).toMatchObject({
    edgeId: "c",
    start: 20,
  });
  expect(moved.layout.tracks[1].clips[0]).toMatchObject({
    edgeId: "a",
    start: 3,
  });
  const removed = resolveVideoTracks(pictures(8), ["b"], [], cut);
  expect(removed.layout.tracks[1].clips).toHaveLength(0);
  expect(removed.length).toBe(20);
  const deleted = resolveVideoTracks(pictures(12, 8), ["a", "b"], [], {
    ...cut,
    tracks: [cut.tracks[0]],
  });
  expect(deleted.layout.tracks[0].clips).toEqual([b]);
});
test("a shorter replacement limits the effective placement without rewriting it", () => {
  const full = resolveVideoTracks(pictures(15), ["a"], []);
  const [main] = full.layout.tracks;
  const saved = {
    ...full.layout,
    tracks: [{ ...main, clips: [{ ...main.clips[0], offset: 7, length: 8 }] }],
  };
  const short = resolveVideoTracks(pictures(5), ["a"], [], saved);
  expect(short.limited).toBe(true);
  expect(short.layout.tracks[0].clips[0]).toMatchObject({
    offset: 4,
    length: 1,
  });
  expect(resolveVideoTracks(pictures(15), ["a"], [], saved).length).toBe(8);
});
test("a split in the last slow-motion frame retains its exact fractional audio offset", () => {
  const plan = resolveVideoTracks(pictures(12), ["a"], []);
  const [main] = plan.layout.tracks;
  const saved = {
    ...plan.layout,
    tracks: [
      {
        ...main,
        clips: [{ ...main.clips[0], offset: 11.5, speed: 0.5, length: 1 }],
      },
    ],
  };
  const opened = resolveVideoTracks(pictures(12), ["a"], [], saved);
  expect(opened.limited).toBe(false);
  expect(opened.layout.tracks[0].clips[0].offset).toBe(11.5);
});
