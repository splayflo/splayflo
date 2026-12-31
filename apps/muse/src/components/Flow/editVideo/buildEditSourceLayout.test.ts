import { expect, test } from "bun:test";
import type { ClipEdit } from "@splayflo/flow";
import { buildEditSourceLayout } from "./buildEditSourceLayout";
import { editVideoSources } from "./fixtures/editVideoSources";

const whole: ClipEdit = { head: 0, tail: 0, points: [] };

test("keeps fast source slots even when the output sampler skips their pictures", () => {
  const layout = buildEditSourceLayout(
    editVideoSources([4]),
    [{ ...whole, points: [{ frame: 0, speed: 2, easing: "linear" }] }],
    false,
    false
  );
  expect(layout.slots.map((slot) => [slot.frame, slot.endTick])).toEqual([
    [0, 0.5],
    [1, 1],
    [2, 1.5],
    [3, 2],
  ]);
  expect(layout.spans).toEqual([{ start: 0, end: 4 }]);
});

test("records the incoming winner at a shared ordinal with original source coordinates", () => {
  const layout = buildEditSourceLayout(
    editVideoSources([4, 4]),
    [
      { ...whole, points: [{ frame: 3, speed: 2, easing: "smooth" }] },
      { ...whole, points: [{ frame: 0, speed: 0.5, easing: "linear" }] },
    ],
    true,
    false
  );
  expect(layout.anchors).toEqual([
    { ordinal: 3, clip: 1, point: { frame: 0, speed: 0.5, easing: "linear" } },
  ]);
  expect(layout.slots[3]).toEqual({
    clip: 0,
    frame: 3,
    speed: 0.5,
    endTick: 8,
  });
});

test("interpolates Linear and Smooth over retained ordinals across a cut", () => {
  for (const easing of ["linear", "smooth"] satisfies ("linear" | "smooth")[]) {
    const layout = buildEditSourceLayout(
      editVideoSources([3, 3]),
      [
        { ...whole, points: [{ frame: 1, speed: 0.5, easing }] },
        { ...whole, points: [{ frame: 2, speed: 1.5, easing: "linear" }] },
      ],
      false,
      false
    );
    expect(layout.anchors.map((anchor) => anchor.ordinal)).toEqual([1, 5]);
    expect(layout.slots[2]?.speed).toBe(easing === "linear" ? 0.75 : 0.656_25);
    expect(layout.slots[3]?.speed).toBe(1);
    expect(layout.slots[4]?.speed).toBe(easing === "linear" ? 1.25 : 1.343_75);
    let endTick = 0;
    for (const slot of layout.slots) {
      endTick += 1 / slot.speed;
      expect(slot.endTick).toBeCloseTo(endTick, 12);
    }
  }
});

test("final omission targets the last nonempty span and deactivates its endpoint", () => {
  const edits: ClipEdit[] = [
    { head: 1, tail: 1, points: [{ frame: 2, speed: 2, easing: "linear" }] },
    whole,
  ];
  const snapshot = structuredClone(edits);
  const layout = buildEditSourceLayout(
    editVideoSources([4, 1]),
    edits,
    true,
    true
  );
  expect(layout.spans).toEqual([
    { start: 1, end: 2 },
    { start: 1, end: 1 },
  ]);
  expect(layout.slots).toEqual([{ clip: 0, frame: 1, speed: 1, endTick: 1 }]);
  expect(layout.anchors).toEqual([]);
  expect(edits).toEqual(snapshot);
});

test("one-frame and empty sources have no invented pictures", () => {
  expect(
    buildEditSourceLayout(editVideoSources([1]), [whole], false, false).slots
  ).toEqual([{ clip: 0, frame: 0, speed: 1, endTick: 1 }]);
  expect(
    buildEditSourceLayout(editVideoSources([1]), [whole], false, true).slots
  ).toEqual([]);
  expect(
    buildEditSourceLayout(editVideoSources([0]), [whole], false, false).slots
  ).toEqual([]);
});
