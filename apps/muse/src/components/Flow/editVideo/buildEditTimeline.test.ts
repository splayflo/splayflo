import { expect, test } from "bun:test";
import type { ClipEdit } from "@splayflo/flow";
import { buildEditTimeline } from "./buildEditTimeline";
import { editVideoSources } from "./fixtures/editVideoSources";

const whole: ClipEdit = { head: 0, tail: 0, points: [] };
const ids = (frames: { clip: number; frame: number }[]) =>
  frames.map((f) => f.clip * 100 + f.frame);

test("trims on original frames before dropping seam and last pictures", () => {
  const frames = buildEditTimeline(
    editVideoSources([6, 5]),
    [
      { ...whole, head: 1, tail: 2 },
      { ...whole, head: 1 },
    ],
    true,
    true
  );
  expect(ids(frames)).toEqual([1, 2, 3, 102, 103]);
  expect(
    buildEditTimeline(editVideoSources([1, 1]), [whole, whole], true, true)
  ).toEqual([]);
});

test("double speed skips frames and half speed holds frames", () => {
  const at = (speed: number) =>
    buildEditTimeline(
      editVideoSources([6]),
      [{ ...whole, points: [{ frame: 1, speed, easing: "linear" }] }],
      false,
      false
    );
  expect(ids(at(2))).toEqual([0, 2, 4]);
  expect(ids(at(0.5))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test("a ramp interpolates over the join and uses the leading point's easing", () => {
  const ramp = (easing: "linear" | "smooth") =>
    buildEditTimeline(
      editVideoSources([9, 9]),
      [
        { ...whole, points: [{ frame: 4, speed: 0.25, easing }] },
        { ...whole, points: [{ frame: 3, speed: 1, easing: "linear" }] },
      ],
      false,
      false
    );
  const linear = ramp("linear");
  const smooth = ramp("smooth");
  const rate = (frames: typeof linear, clip: number, frame: number) =>
    frames.find((f) => f.clip === clip && f.frame === frame)?.speed;
  expect(rate(linear, 0, 6)).toBeCloseTo(0.4375);
  expect(rate(smooth, 0, 6)).toBeLessThan(0.4375);
  expect(rate(smooth, 1, 1)).toBeGreaterThan(0.8125);
  expect(rate(smooth, 1, 3)).toBe(1);
});

test("replacing a clip with a shorter source keeps trims within its frame count", () => {
  expect(
    ids(
      buildEditTimeline(
        editVideoSources([4]),
        [{ ...whole, head: 82, tail: 99 }],
        false,
        false
      )
    )
  ).toEqual([3]);
});

test("a point on the incoming copy of a Seamless frame controls the retained copy", () => {
  const ramp: ClipEdit = {
    ...whole,
    points: [
      { frame: 0, speed: 0.25, easing: "linear" },
      { frame: 3, speed: 1, easing: "linear" },
    ],
  };
  const frames = buildEditTimeline(
    editVideoSources([4, 5]),
    [whole, ramp],
    true,
    false
  );
  expect(frames.filter((f) => f.clip === 0 && f.frame === 3)).toHaveLength(4);
  expect(frames.filter((f) => f.clip === 1 && f.frame === 0)).toHaveLength(0);
  expect(frames.find((f) => f.clip === 1 && f.frame === 1)?.speed).toBeCloseTo(
    0.5
  );
});

test("the later incoming anchor wins a collision on the shared picture", () => {
  const frames = buildEditTimeline(
    editVideoSources([4, 4]),
    [
      { ...whole, points: [{ frame: 3, speed: 2, easing: "smooth" }] },
      { ...whole, points: [{ frame: 0, speed: 0.5, easing: "linear" }] },
    ],
    true,
    false
  );
  expect(frames).toHaveLength(14);
  expect(frames.every((frame) => frame.speed === 0.5)).toBe(true);
  expect(ids(frames)).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3, 101, 101, 102, 102, 103, 103,
  ]);
});

test("one-frame sources obey final-frame omission without an empty phantom frame", () => {
  expect(
    ids(buildEditTimeline(editVideoSources([1]), [whole], false, false))
  ).toEqual([0]);
  expect(
    buildEditTimeline(editVideoSources([1]), [whole], false, true)
  ).toEqual([]);
  expect(
    ids(buildEditTimeline(editVideoSources([2]), [whole], false, true))
  ).toEqual([0]);
});
