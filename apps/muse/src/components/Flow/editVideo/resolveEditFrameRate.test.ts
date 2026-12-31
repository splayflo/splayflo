import { expect, test } from "bun:test";
import type { EditArrangement } from "@splayflo/flow";
import { buildSourceClock } from "./buildSourceClock";
import { editVideoSources } from "./fixtures/editVideoSources";
import { resolveEditFrameRate } from "./resolveEditFrameRate";
import { resolveVideoTracks } from "./resolveVideoTracks";

test("reordering or replacing the first input leaves saved cuts contiguous at the original rate", () => {
  const build = (
    edges: string[],
    rates: number[],
    layout?: EditArrangement
  ) => {
    const fps = resolveEditFrameRate(layout, edges, rates);
    const { tracks } = editVideoSources(rates);
    for (const [i, track] of tracks.entries()) {
      track.boundaries = track.boundaries.map((_, n) => n / rates[i]);
    }
    const { pictures } = buildSourceClock(tracks, [], false, false, fps);
    return resolveVideoTracks(pictures, edges, [], layout);
  };
  const original = build(["a", "b"], [24, 12]);
  const saved = { ...original.layout, fps: 24 };
  for (const reopened of [
    build(["b", "a"], [12, 24], saved),
    build(["a", "b"], [30, 12], saved),
    build(["b", "a"], [12, 24], original.layout),
  ]) {
    expect(reopened.length).toBe(48);
    expect(reopened.layout.tracks).toEqual(original.layout.tracks);
    expect(reopened.limited).toBe(false);
  }
  expect(resolveEditFrameRate(saved, ["b"], [12])).toBe(24);
  expect(resolveEditFrameRate(original.layout, ["b"], [12])).toBe(12);
});
