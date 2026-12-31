import { expect, test } from "bun:test";
import { VideoSample } from "mediabunny";
import { buildSourceClock } from "./buildSourceClock";
import { compositeEditSamples } from "./compositeEditSamples";
import { editVideoSources } from "./fixtures/editVideoSources";
import type { EditTrack } from "./indexEditTracks";
import { resolveVideoTracks } from "./resolveVideoTracks";

test("the preview range visits exactly the same samples as the corresponding portion of export", async () => {
  const track = (timestamps: number[]): EditTrack => ({
    timestamps,
    boundaries: [],
    sink: {
      async *samplesAtTimestamps(times) {
        for await (const timestamp of times) {
          yield new VideoSample(new Uint8Array(4), {
            format: "RGBA",
            codedWidth: 1,
            codedHeight: 1,
            timestamp,
          });
        }
      },
    },
  });
  const tracks = [track([0.02, 0.07, 0.11]), track([8.5, 8.6])];
  const pictures = [[1, 1, 2], [1]].map((frames, clip) =>
    frames.map((frame) => ({ clip, frame, speed: 1 }))
  );
  const plan = resolveVideoTracks(pictures, ["a", "b"], []);
  const timestamps = async (start?: number, end?: number) => {
    const seen: number[] = [];
    for await (const sample of compositeEditSamples(
      plan,
      tracks,
      { width: 1, height: 1 },
      new AbortController().signal,
      start,
      end,
      start === undefined ? undefined : {}
    )) {
      seen.push(sample.timestamp);
      sample.close();
    }
    return seen;
  };
  expect(await timestamps()).toEqual([0.07, 0.07, 0.11, 8.6]);
  expect(await timestamps(1, 4)).toEqual([0.07, 0.11, 8.6]);
});

test("the upper track covers the lower without decoding occluded frames, then reveals it in sync", async () => {
  const { tracks } = editVideoSources([8, 4]);
  const reads: number[] = [];
  for (const [i, track] of tracks.entries()) {
    track.width = 1;
    track.height = 1;
    track.timestamps = track.timestamps.map((_, frame) => i * 100 + frame);
    track.sink = {
      async *samplesAtTimestamps(times) {
        for await (const timestamp of times) {
          reads.push(timestamp);
          yield new VideoSample(new Uint8Array(4), {
            format: "RGBA",
            codedWidth: 1,
            codedHeight: 1,
            timestamp,
          });
        }
      },
    };
  }
  const { pictures } = buildSourceClock(tracks, [], false, false, 24);
  const ids = ["first", "second"];
  const { layout } = resolveVideoTracks(pictures, ids, []);
  const [main] = layout.tracks;
  const [a, b] = main.clips;
  const run = async (hidden: boolean, from = 0, to = 8) => {
    const plan = resolveVideoTracks(pictures, ids, [], {
      ...layout,
      tracks: [
        { ...main, clips: [a] },
        { ...main, hidden, clips: [{ ...b, start: 2, offset: 1, length: 3 }] },
      ],
    });
    const result: number[] = [];
    for await (const sample of compositeEditSamples(
      plan,
      tracks,
      { width: 1, height: 1 },
      new AbortController().signal,
      from,
      to
    )) {
      result.push(sample.timestamp);
      sample.close();
    }
    return result;
  };
  expect(await run(false)).toEqual([0, 1, 101, 102, 103, 5, 6, 7]);
  expect(reads).toEqual([0, 1, 101, 102, 103, 5, 6, 7]);
  expect(await run(false, 3, 6)).toEqual([102, 103, 5]);
  expect(await run(true, 3, 6)).toEqual([3, 4, 5]);
});
test("paused transforms reuse decoder frames, cap retained frames and never leak preview size into export", async () => {
  const { tracks } = editVideoSources([7]);
  let reads = 0;
  tracks[0].sink = {
    async *samplesAtTimestamps(times) {
      for await (const timestamp of times) {
        reads++;
        yield new VideoSample(new Uint8Array(16), {
          format: "RGBA",
          codedWidth: 2,
          codedHeight: 2,
          timestamp,
        });
      }
    },
  };
  const { pictures } = buildSourceClock(tracks, [], false, false, 24);
  const plan = resolveVideoTracks(pictures, ["a"], []);
  const stills = new Map<string, VideoSample>();
  for (const frame of [0, 0, 1, 1, 2, 3, 4, 0]) {
    for await (const sample of compositeEditSamples(
      plan,
      tracks,
      { width: 1, height: 1 },
      new AbortController().signal,
      frame,
      frame + 1,
      { stills }
    )) {
      expect(sample.timestamp).toBe(frame / 24);
      sample.close();
    }
    expect(stills.size).toBeLessThanOrEqual(4);
  }
  expect(reads).toBe(6);
  for (const sample of stills.values()) {
    sample.close();
  }
  for await (const sample of compositeEditSamples(
    plan,
    tracks,
    { width: 2, height: 2 },
    new AbortController().signal,
    0,
    1
  )) {
    expect(sample.displayWidth).toBe(2);
    sample.close();
  }
  expect(reads).toBe(7);
});
