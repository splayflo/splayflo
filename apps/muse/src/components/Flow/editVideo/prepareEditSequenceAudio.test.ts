import { beforeEach, expect, mock, test } from "bun:test";
import "./fixtures/testAudioBuffer";
import type {
  AudioMediaRef,
  EditSequenceAudio,
  EditSoundCue,
} from "@splayflo/flow";

const actual = { ...(await import("./readEditSequenceRecording")) };
let decodeImpl: (blob: Blob, signal: AbortSignal) => Promise<AudioBuffer>;
const decode = mock((blob: Blob, signal: AbortSignal) =>
  decodeImpl(blob, signal)
);
mock.module("./readEditSequenceRecording", () => ({
  ...actual,
  readEditSequenceRecording: decode,
}));
const { prepareEditSequenceAudio } = await import("./prepareEditSequenceAudio");

const media: AudioMediaRef = {
  kind: "audio",
  assetId: "sound",
  mime: "audio/wav",
  size: 1,
  name: "Launch.wav",
  durationMs: 1000,
};
const cue: EditSoundCue = {
  id: "cue",
  media,
  startSeconds: 0,
  sourceStartSeconds: 0,
  durationSeconds: 1,
  fadeInSeconds: 0,
  fadeOutSeconds: 0,
};
const settings: EditSequenceAudio = {
  version: 1,
  soundtrack: { media, muted: false },
  effects: [cue, { ...cue, id: "second" }],
};

beforeEach(() => {
  decode.mockClear();
  decodeImpl = async () =>
    new AudioBuffer({
      sampleRate: 48_000,
      numberOfChannels: 2,
      length: 48_000,
    });
});

test("fetches and decodes a repeated asset once across soundtrack and multiple cues", async () => {
  const source = new Blob(["audio"]);
  const getBlob = mock(async () => source);
  const saved = structuredClone(settings);
  const result = await prepareEditSequenceAudio(
    settings,
    getBlob,
    new AbortController().signal
  );
  expect(getBlob).toHaveBeenCalledTimes(1);
  expect(getBlob).toHaveBeenCalledWith("sound");
  expect(decode).toHaveBeenCalledTimes(1);
  expect(decode.mock.calls[0]?.[0]).toBe(source);
  expect(result.soundtrack).toBe(result.effects[0]?.buffer);
  expect(result.effects[0]?.buffer).toBe(result.effects[1]?.buffer);
  expect(result.effects.map((effect) => effect.cue)).toEqual([
    ...settings.effects,
  ]);
  expect(settings).toEqual(saved);
});

test("muted missing soundtrack is skipped while distinct effects remain audible", async () => {
  const alternate = { ...media, assetId: "effect", name: "Effect.wav" };
  const getBlob = mock(async (id: string) =>
    id === "effect" ? new Blob(["effect"]) : undefined
  );
  const result = await prepareEditSequenceAudio(
    {
      ...settings,
      soundtrack: { media, muted: true },
      effects: [{ ...cue, media: alternate }],
    },
    getBlob,
    new AbortController().signal
  );
  expect(result.soundtrack).toBeNull();
  expect(getBlob).toHaveBeenCalledTimes(1);
  expect(getBlob).toHaveBeenCalledWith("effect");
  expect(decode).toHaveBeenCalledTimes(1);
  expect(result.effects).toHaveLength(1);
  const empty = await prepareEditSequenceAudio(
    { version: 1, soundtrack: { media, muted: true }, effects: [] },
    getBlob,
    new AbortController().signal
  );
  expect(empty).toEqual({ soundtrack: null, effects: [] });
  expect(getBlob).toHaveBeenCalledTimes(1);
});

test("missing and undecodable audible recordings fail by name and are not cached as success", async () => {
  const controller = new AbortController();
  await expect(
    prepareEditSequenceAudio(settings, async () => undefined, controller.signal)
  ).rejects.toThrow("Launch.wav");
  expect(decode).not.toHaveBeenCalled();
  decodeImpl = async () => {
    throw new Error("Bad codec");
  };
  const getBlob = mock(async () => new Blob(["bad"]));
  await expect(
    prepareEditSequenceAudio(settings, getBlob, controller.signal)
  ).rejects.toThrow("Launch.wav");
  await expect(
    prepareEditSequenceAudio(settings, getBlob, controller.signal)
  ).rejects.toThrow("Bad codec");
  expect(getBlob).toHaveBeenCalledTimes(2);
  expect(decode).toHaveBeenCalledTimes(2);
});

test("a missing muted lane, silent clip or zero gain never blocks another track", async () => {
  const get = mock(async (_assetId: string) => new Blob(["valid"]));
  const audio = await prepareEditSequenceAudio(
    {
      version: 1,
      soundtrack: null,
      tracks: [{ muted: true }, { muted: false }],
      effects: [
        { ...cue, track: 0 },
        { ...cue, track: 1, id: "quiet", muted: true },
        { ...cue, id: "zero", track: 1, volume: 0 },
        {
          ...cue,
          id: "live",
          track: 1,
          media: { ...cue.media, assetId: "live" },
        },
      ],
    },
    get,
    new AbortController().signal
  );
  expect(get.mock.calls).toEqual([["live"]]);
  expect(audio.effects.map((e) => e.cue.id)).toEqual(["live"]);
});

test("an aborted preparation never fetches or publishes a ready result", async () => {
  const controller = new AbortController();
  controller.abort();
  const getBlob = mock(async () => new Blob(["data"]));
  await expect(
    prepareEditSequenceAudio(settings, getBlob, controller.signal)
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(getBlob).not.toHaveBeenCalled();
  expect(decode).not.toHaveBeenCalled();
});

test("abort after fetch or decode rejects before returning prepared audio", async () => {
  const duringFetch = new AbortController();
  await expect(
    prepareEditSequenceAudio(
      settings,
      async () => {
        duringFetch.abort();
        return new Blob(["data"]);
      },
      duringFetch.signal
    )
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(decode).not.toHaveBeenCalled();
  const duringDecode = new AbortController();
  const recordings = new Map<string, AudioBuffer>();
  decodeImpl = async () => {
    duringDecode.abort();
    return new AudioBuffer({ sampleRate: 48_000, length: 1 });
  };
  await expect(
    prepareEditSequenceAudio(
      settings,
      async () => new Blob(["data"]),
      duringDecode.signal,
      recordings
    )
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(recordings.size).toBe(0);
});

test("workspace cache reuses successful assets across cue edits and unmute without hiding failures", async () => {
  const recordings = new Map<string, AudioBuffer>();
  const get = mock(async () => new Blob(["audio"]));
  const controller = new AbortController();
  const first = await prepareEditSequenceAudio(
    settings,
    get,
    controller.signal,
    recordings
  );
  const next = await prepareEditSequenceAudio(
    { ...settings, effects: [{ ...cue, startSeconds: 2 }] },
    get,
    controller.signal,
    recordings
  );
  expect(next.soundtrack).toBe(first.soundtrack);
  expect(next.effects[0]?.cue.startSeconds).toBe(2);
  expect(get).toHaveBeenCalledTimes(1);
  expect(decode).toHaveBeenCalledTimes(1);
  await prepareEditSequenceAudio(
    { ...settings, soundtrack: { media, muted: true }, effects: [] },
    get,
    controller.signal,
    recordings
  );
  await prepareEditSequenceAudio(
    { ...settings, effects: [] },
    get,
    controller.signal,
    recordings
  );
  expect(decode).toHaveBeenCalledTimes(1);
  decodeImpl = async () => {
    throw new Error("Bad new asset");
  };
  await expect(
    prepareEditSequenceAudio(
      {
        ...settings,
        soundtrack: { media: { ...media, assetId: "new" }, muted: false },
        effects: [],
      },
      get,
      controller.signal,
      recordings
    )
  ).rejects.toThrow("Bad new asset");
  expect(recordings.has("new")).toBe(false);
});
