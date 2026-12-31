import { beforeEach, expect, mock, test } from "bun:test";
import "@/components/Flow/editVideo/fixtures/testAudioBuffer";
import type { EditSequenceAudio } from "@splayflo/flow";

const actual = { ...(await import("mediabunny")) };
let written: AudioBuffer[] = [];
let decoded: number[] = [];
let closed = 0;
mock.module("mediabunny", () => ({
  ...actual,
  canEncodeVideo: async () => true,
  BufferTarget: class {
    buffer = new ArrayBuffer(1);
  },
  Output: class {
    target: { buffer: ArrayBuffer };
    constructor(options: { target: { buffer: ArrayBuffer } }) {
      this.target = options.target;
    }
    addVideoTrack() {}
    addAudioTrack() {}
    async start() {}
    async finalize() {}
    async cancel() {}
  },
  VideoSampleSource: class {
    async add() {}
    close() {}
  },
  AudioBufferSource: class {
    async add(buffer: AudioBuffer) {
      written.push(buffer);
    }
    close() {}
  },
}));
const openActual = { ...(await import("./openJoinTracks")) };
mock.module("./openJoinTracks", () => ({
  ...openActual,
  openJoinTracks: async () => ({
    ok: true,
    width: 320,
    height: 240,
    fps: 24,
    tracks: [{ bitrate: null, track: {}, width: 320, height: 240 }],
    close: () => {
      closed++;
    },
  }),
}));
const indexActual = {
  ...(await import("@/components/Flow/editVideo/indexEditTracks")),
};
mock.module("@/components/Flow/editVideo/indexEditTracks", () => ({
  ...indexActual,
  indexEditTracks: async () => [
    {
      timestamps: [0, 1 / 24, 2 / 24, 3 / 24],
      boundaries: [0, 1 / 24, 2 / 24, 3 / 24, 4 / 24],
      width: 320,
      height: 240,
      sink: {
        async *samplesAtTimestamps(times: Iterable<number>) {
          for (const t of times) {
            decoded.push(t);
            yield {
              displayWidth: 320,
              displayHeight: 240,
              setTimestamp() {},
              setDuration() {},
              close() {},
            };
          }
        },
      },
    },
  ],
}));
const readActual = {
  ...(await import("@/components/Flow/editVideo/readEditAudio")),
};
mock.module("@/components/Flow/editVideo/readEditAudio", () => ({
  ...readActual,
  readEditAudio: async () => null,
}));
const recordingActual = {
  ...(await import("@/components/Flow/editVideo/readEditSequenceRecording")),
};
mock.module("@/components/Flow/editVideo/readEditSequenceRecording", () => ({
  ...recordingActual,
  readEditSequenceRecording: async () => {
    const buffer = new AudioBuffer({
      sampleRate: 48_000,
      numberOfChannels: 2,
      length: 48_000,
    });
    buffer.getChannelData(1)[17] = 0.75;
    return buffer;
  },
}));
const { joinVideos } = await import("./joinVideos");
beforeEach(() => {
  written = [];
  decoded = [];
  closed = 0;
});
const settings: EditSequenceAudio = {
  version: 1,
  soundtrack: null,
  effects: [
    {
      id: "cue",
      media: {
        kind: "audio",
        assetId: "sound",
        mime: "audio/wav",
        size: 1,
        name: "Sound.wav",
        durationMs: 1000,
      },
      startSeconds: 3 / 24,
      sourceStartSeconds: 0,
      durationSeconds: 1 / 24,
      fadeInSeconds: 0,
      fadeOutSeconds: 0,
    },
  ],
};
const options = {
  inputs: [new Blob(["video"])],
  edits: [{ head: 0, tail: 0, points: [] }],
  seamless: false,
  loop: false,
};

test("an active source with all its retained pictures dropped explains how to recover before encoding", async () => {
  const result = await joinVideos({
    ...options,
    loop: true,
    edits: [{ head: 3, tail: 0, points: [] }],
    signal: new AbortController().signal,
  });
  expect(result).toMatchObject({
    ok: false,
    error: expect.stringMatching(/Input 1.*Open the editor/),
  });
  expect(decoded).toHaveLength(0);
  expect(closed).toBe(1);
});

test("saved cue assets pass through real preparation/mixing into the encoder's audio stream", async () => {
  const getBlob = mock(async () => new Blob(["recording"]));
  const result = await joinVideos({
    ...options,
    audio: { settings, getBlob },
    signal: new AbortController().signal,
  });
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error);
  }
  expect(result.durationMs).toBe(167);
  expect(decoded).toEqual([0, 1 / 24, 2 / 24, 3 / 24]);
  expect(getBlob).toHaveBeenCalledWith("sound");
  expect(written).toHaveLength(1);
  expect(written[0]?.length).toBe(8000);
  expect(written[0]?.getChannelData(1).indexOf(0.75)).toBe(6017);
  expect(written[0]?.getChannelData(0).some(Boolean)).toBe(false);
  expect(closed).toBe(1);
});

test("an audible missing recording prevents a misleading silent export", async () => {
  await expect(
    joinVideos({
      ...options,
      audio: { settings, getBlob: async () => undefined },
      signal: new AbortController().signal,
    })
  ).rejects.toThrow("Sound.wav");
  expect(written).toHaveLength(0);
  expect(closed).toBe(1);
});

test("a missing recording starting at the first excluded frame does not block a shorter MP4", async () => {
  const getBlob = mock(async () => undefined);
  const result = await joinVideos({
    ...options,
    loop: true,
    audio: { settings, getBlob },
    signal: new AbortController().signal,
  });
  expect(result).toMatchObject({ ok: true, durationMs: 125 });
  expect(getBlob).not.toHaveBeenCalled();
  expect(written).toHaveLength(0);
});

test("render encodes the placed segment and clips the audio bed to its duration", async () => {
  const piece = {
    id: "cut",
    edgeId: "e",
    start: 0,
    length: 2,
    offset: 1,
    speed: 1,
    muted: false,
    volume: 1,
    scale: 1,
    x: 0.5,
    y: 0.5,
    opacity: 1,
  };
  const result = await joinVideos({
    ...options,
    arrangement: {
      edgeIds: ["e"],
      layout: {
        version: 1,
        wires: ["e"],
        tracks: [{ muted: false, hidden: false, clips: [piece] }],
      },
    },
    audio: {
      settings: {
        ...settings,
        effects: settings.effects.map((cue) => ({
          ...cue,
          startSeconds: 0,
          volume: 0.5,
        })),
      },
      getBlob: async () => new Blob(["sound"]),
    },
    signal: new AbortController().signal,
  });
  expect(result).toMatchObject({ ok: true, durationMs: 83 });
  expect(decoded).toEqual([1 / 24, 2 / 24]);
  expect(written[0].length).toBe(4000);
  expect(written[0].getChannelData(1)[17]).toBe(0.375);
});

test("export uses the saved clock even after the first input changes frame rate", async () => {
  const result = await joinVideos({
    ...options,
    arrangement: {
      edgeIds: ["e"],
      layout: {
        version: 1,
        fps: 12,
        wires: ["e"],
        tracks: [
          {
            muted: false,
            hidden: false,
            clips: [
              {
                id: "cut",
                edgeId: "e",
                start: 0,
                length: 2,
                offset: 0,
                speed: 1,
                muted: false,
                volume: 1,
                scale: 1,
                x: 0.5,
                y: 0.5,
                opacity: 1,
              },
            ],
          },
        ],
      },
    },
    signal: new AbortController().signal,
  });
  expect(result).toMatchObject({ ok: true, durationMs: 167 });
  expect(decoded).toEqual([0, 2 / 24]);
});
