import { expect, test } from "bun:test";
import type { VideoPlacement } from "@splayflo/flow";
import { editVideoSources } from "./fixtures/editVideoSources";
import { getPictureHandle } from "./getPictureHandle";
import { resolveVideoTracks } from "./resolveVideoTracks";

const sources = editVideoSources([24, 24]);
const ids = ["back", "front"];
const pictures = ids.map((_, clip) =>
  Array.from({ length: 24 }, (_v, frame) => ({ clip, frame, speed: 1 }))
);
const layout = resolveVideoTracks(pictures, ids, []).layout;
const [a, b] = layout.tracks[0].clips;
const back = { ...a, x: 0, scale: 0.5 };
const front = { ...b, start: 0, scale: 0.5 };
function handle(above: VideoPlacement[], at = 0) {
  const plan = resolveVideoTracks(pictures, ids, [], {
    ...layout,
    tracks: [back, ...above].map((clip) => ({
      hidden: false,
      muted: false,
      clips: [clip],
    })),
  });
  return getPictureHandle(
    plan,
    sources,
    { kind: "video", clip: { ...back, available: 24 }, id: back.id, index: 0 },
    at
  );
}
test("transparent, future and adjacent overlays leave the entire selected picture draggable", () => {
  const free = handle([])?.regions;
  expect(free).toEqual([{ left: 0, top: 0, right: 160, bottom: 120 }]);
  expect(handle([{ ...front, x: 1 }])?.regions).toEqual(free);
  expect(handle([{ ...front, x: 0, opacity: 0.9 }])?.regions).toEqual(free);
  expect(handle([{ ...front, x: 0, start: 1 }])?.regions).toEqual(free);
  expect(handle([], 24)).toBeNull();
});
test("opaque layers subtract only their actual overlap, including disjoint areas and full coverage", () => {
  expect(handle([front])?.regions).toEqual([
    { left: 0, top: 0, right: 80, bottom: 120 },
  ]);
  expect(handle([{ ...front, x: 0 }])?.regions).toEqual([]);
  const center = { ...front, scale: 0.25, x: 1 / 6 };
  const regions = handle([center])?.regions ?? [];
  expect(regions).toHaveLength(4);
  expect(
    regions.reduce((sum, r) => sum + (r.right - r.left) * (r.bottom - r.top), 0)
  ).toBe(160 * 120 - 80 * 60);
  expect(handle([front, { ...front, id: "second", x: 0 }])?.regions).toEqual(
    []
  );
});
