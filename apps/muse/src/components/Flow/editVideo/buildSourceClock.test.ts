import { expect, test } from "bun:test";
import "./fixtures/testAudioBuffer";
import { buildSourceClock } from "./buildSourceClock";
import { editVideoSources } from "./fixtures/editVideoSources";
import { prepareEditAudio } from "./prepareEditAudio";

test("different source frame rates keep their original duration on the first clip's clock", () => {
  const { tracks } = editVideoSources([24, 12, 48]);
  for (const track of tracks) {
    const rate = track.timestamps.length;
    track.boundaries = track.boundaries.map((_, frame) => frame / rate);
    track.timestamps = track.timestamps.map((_, frame) => (frame + 0.5) / rate);
  }
  const clock = buildSourceClock(tracks, [], false, false, 24);
  expect(clock.frames.length).toBe(72);
  expect(clock.pictures.map((p) => p.length)).toEqual([24, 24, 24]);
  expect(clock.pictures[1].slice(0, 4).map((f) => f.frame)).toEqual([
    0, 0, 1, 1,
  ]);
  expect(clock.pictures[2].slice(0, 4).map((f) => f.frame)).toEqual([
    0, 2, 4, 6,
  ]);
});

test("a variable-rate shot changes cadence at its recorded time and keeps camera audio on the same clock", () => {
  const { tracks } = editVideoSources([90], true);
  const [shot] = tracks;
  // A second of 60 fps, then a second of 30 fps. The container starts at 5s.
  shot.boundaries = shot.boundaries.map((_, i) =>
    i <= 60 ? 5 + i / 60 : 6 + (i - 60) / 30
  );
  if (!shot.audio) {
    throw new Error("Missing test audio");
  }
  shot.audio.start = 5;
  const samples = shot.audio.buffer.getChannelData(0);
  for (const i of [12_000, 48_000, 61_000]) {
    samples[i] = 1;
  }
  for (const fps of [24, 45]) {
    const { frames } = buildSourceClock(tracks, [], false, false, fps);
    expect(frames).toHaveLength(fps * 2);
    expect(frames[fps].frame).toBe(60);
    expect(frames[fps + 1].frame).toBe(Math.floor(60 + 30 / fps));
    const [span] = prepareEditAudio(tracks, frames, [], false, fps);
    const output = span?.buffer.getChannelData(0);
    for (const i of [12_000, 48_000, 61_000]) {
      expect(output?.[i]).toBeCloseTo(1, 4);
    }
  }
});

test("resampling preserves the very first audio sample at the beginning and after a cut", () => {
  for (const [fps, rates] of [
    [29.97, [25]],
    [24, [30, 25]],
  ] satisfies [number, number[]][]) {
    const { tracks } = editVideoSources(rates, true);
    for (const [index, shot] of tracks.entries()) {
      shot.boundaries = shot.boundaries.map((_, i) => i / rates[index]);
      if (!shot.audio) {
        throw new Error("Missing test audio");
      }
      shot.audio.buffer.getChannelData(0)[0] = 1;
    }
    const { frames } = buildSourceClock(tracks, [], false, false, fps);
    for (const span of prepareEditAudio(tracks, frames, [], false, fps)) {
      expect(span?.buffer.getChannelData(0)[0]).toBe(1);
    }
  }
});

test("rounding presentation timestamps to microseconds does not repeat alternating pictures", () => {
  const { tracks } = editVideoSources([48]);
  tracks[0].boundaries = tracks[0].boundaries.map(
    (v) => Math.round(v * 1e6) / 1e6
  );
  const { frames } = buildSourceClock(tracks, [], false, false, 24);
  expect(frames.map((f) => f.frame)).toEqual(
    Array.from({ length: 48 }, (_, i) => i)
  );
});

test("close frame rates are resampled over long recordings", () => {
  const { tracks } = editVideoSources([30_000]);
  tracks[0].boundaries = tracks[0].boundaries.map((_, frame) => frame / 30);
  const { frames } = buildSourceClock(tracks, [], false, false, 30_000 / 1001);
  expect(frames).toHaveLength(29_971);
});

test("reordering wires keeps the same dropped, partial and retimed source frames under a saved cut", () => {
  const { tracks } = editVideoSources([10, 5]);
  const [a, b] = tracks;
  b.boundaries = b.boundaries.map((_, i) => i / 30);
  const edits = [
    { head: 1, tail: 0, points: [{ frame: 2, speed: 0.75, easing: "linear" }] },
    { head: 0, tail: 0, points: [{ frame: 3, speed: 1, easing: "linear" }] },
  ] satisfies Parameters<typeof buildSourceClock>[1];
  const original = buildSourceClock(tracks, edits, true, true, 24);
  const moved = buildSourceClock([b, a], [...edits].reverse(), true, true, 24, {
    wires: ["a", "removed", "b"],
    edgeIds: ["b", "a"],
  });
  expect(moved.pictures[1].map((p) => p.frame)).toEqual(
    original.pictures[0].map((p) => p.frame)
  );
  expect(moved.pictures[0].map((p) => p.frame)).toEqual(
    original.pictures[1].map((p) => p.frame)
  );
});
