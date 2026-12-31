import { expect, test } from "bun:test";
import "./fixtures/testAudioBuffer";
import { buildEditTimeline } from "./buildEditTimeline";
import { prepareEditAudio } from "./prepareEditAudio";

test("picture holds and variable source frame lengths map both channels to the same output clock", () => {
  const buffer = new AudioBuffer({
    length: 48_000,
    sampleRate: 48_000,
    numberOfChannels: 2,
  });
  buffer.getChannelData(1)[12_000] = 1;
  // The track begins a quarter second after picture. Its click is at source
  // time 1.5 s, halfway through a picture held for three output frames.
  const tracks = [
    { audio: { buffer, start: 1.25 }, boundaries: [1, 1.125, 1.875, 2] },
  ];
  const pictures = buildEditTimeline({ tracks, fps: 4 }, [], false, false);
  expect(pictures.map((sample) => sample.frame)).toEqual([0, 1, 1, 1]);
  expect(pictures.map((sample) => sample.sourceTime)).toEqual([
    1, 1.25, 1.5, 1.75,
  ]);
  const [span] = prepareEditAudio(
    tracks,
    pictures,
    [{ head: 0, tail: 0, points: [] }],
    false,
    4
  );
  expect(span?.buffer.length).toBe(48_000);
  expect(span?.buffer.getChannelData(0).some(Boolean)).toBe(false);
  expect(span?.buffer.getChannelData(1).indexOf(1)).toBe(24_000);
});
