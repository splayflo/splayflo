import { expect, test } from "bun:test";
import { readEditArrangement } from "./readEditArrangement";
import type { EditArrangement } from "./types";

const clip = {
  id: "main",
  edgeId: "e1",
  start: 2,
  offset: 1.5,
  length: 10,
  speed: 0.5,
  muted: false,
  volume: 1.3,
  x: 0,
  y: 0.2,
  scale: 0.4,
  opacity: 1,
};
const base = { hidden: false, muted: false, clips: [clip] };
const layout = {
  version: 1,
  wires: ["e1", "removed"],
  tracks: [base, { ...base, hidden: true, clips: [{ ...clip, id: "above" }] }],
} satisfies EditArrangement;

test("the saved output clock is optional on old cuts and must be a positive finite rate", () => {
  const saved = { ...layout, fps: 30_000 / 1001 };
  expect(readEditArrangement(saved)).toEqual(saved);
  expect(readEditArrangement(layout)).toEqual(layout);
  for (const fps of [0, -1, "24", null, Number.POSITIVE_INFINITY, Number.NaN]) {
    expect(readEditArrangement({ ...layout, fps })).toBeNull();
  }
});

test("overlap across tracks, empty tracks and repeated uses of a wire round-trip independently", () => {
  const copy = readEditArrangement({
    ...layout,
    tracks: [...layout.tracks, { ...base, clips: [] }],
  });
  expect(copy?.tracks).toEqual([...layout.tracks, { ...base, clips: [] }]);
  expect(copy?.tracks[0].clips[0]).not.toBe(clip);
  expect(copy?.wires).toEqual(layout.wires);
});
test("track identities survive a reload and cannot collide even on empty tracks", () => {
  const main = { ...base, id: "main" };
  const top = { ...base, id: "top", clips: [] };
  const saved = { ...layout, tracks: [main, top] };
  expect(readEditArrangement(saved)).toEqual(saved);
  for (const id of ["main", " ", 42]) {
    expect(
      readEditArrangement({ ...saved, tracks: [main, { ...top, id }] })
    ).toBeNull();
  }
});
test("a retimed cut can use part of its last source step but cannot omit the entire step", () => {
  const saved = (tailTrim: number) => ({
    ...layout,
    tracks: [{ ...base, clips: [{ ...clip, speed: 2, tailTrim }] }],
  });
  expect(readEditArrangement(saved(1.5))).toEqual(saved(1.5));
  for (const invalid of [-1, 2, 2.5, Number.NaN]) {
    expect(readEditArrangement(saved(invalid))).toBeNull();
  }
});
test("rejects ambiguous clip identities, unsafe geometry and same-track overlaps", () => {
  for (const bad of [
    null,
    {},
    { ...layout, version: 2 },
    { ...layout, wires: ["e1", "e1"] },
    { ...layout, tracks: [] },
    { ...layout, tracks: [base, base] },
    {
      ...layout,
      tracks: [
        { ...base, clips: [clip, { ...clip, id: "second", start: 11 }] },
      ],
    },
  ]) {
    expect(readEditArrangement(bad)).toBeNull();
  }
  for (const patch of [
    { id: " " },
    { edgeId: "missing" },
    { start: -1 },
    { start: 1.5 },
    { length: 0 },
    { offset: Number.NaN },
    { speed: 0 },
    { volume: 3 },
    { muted: "yes" },
    { opacity: 2 },
    { scale: 0 },
    { x: -1 },
    { y: Number.POSITIVE_INFINITY },
  ]) {
    expect(
      readEditArrangement({
        ...layout,
        tracks: [{ ...base, clips: [{ ...clip, ...patch }] }],
      })
    ).toBeNull();
  }
});
