import { expect, test } from "bun:test";
import "./fixtures/testAudioBuffer";
import {
  type ClipEdit,
  type EditSequenceAudio,
  type EditSoundCue,
  readEditSequenceAudio,
} from "@splayflo/flow";
import { applyTimelineEdit } from "./applyTimelineEdit";
import { buildTimelineModel } from "./buildTimelineModel";
import { mixEditAudio } from "./mixEditAudio";
import type { AudioSpan } from "./prepareEditAudio";
import { resolveVideoTracks } from "./resolveVideoTracks";
import { serializeTimelineEdit } from "./serializeTimelineEdit";
import type { PreparedEditSequenceAudio } from "./types";

function mixRecordings(
  length: number,
  fps: number,
  sequence: PreparedEditSequenceAudio
) {
  return mixEditAudio([], [], { length, audible: [] }, fps, sequence);
}

function mixClips(
  spans: readonly AudioSpan[],
  edits: readonly ClipEdit[],
  fps: number,
  sequence?: PreparedEditSequenceAudio
) {
  const pictures = spans.map(({ count }, clip) =>
    Array.from({ length: count }, (_, frame) => ({ clip, frame, speed: 1 }))
  );
  const plan = resolveVideoTracks(
    pictures,
    spans.map((_, i) => String(i)),
    edits
  );
  return mixEditAudio(spans, edits, plan, fps, sequence);
}

test("overlaid camera sound follows split, trim, speed, gain and track mute independently of picture visibility", () => {
  const pictures = [0, 1].map((clip) =>
    Array.from({ length: 6 }, (_, frame) => ({ clip, frame, speed: 1 }))
  );
  const ids = ["a", "b"];
  const audio = [0, 1].map((i) => {
    const buffer = new AudioBuffer({ sampleRate: 48_000, length: 12_000 });
    if (i === 0) {
      buffer.getChannelData(0).fill(0.25);
    } else {
      buffer.getChannelData(0)[4020] = 0.5;
    }
    return { buffer, first: 6 * i, count: 6 };
  });
  const { layout } = resolveVideoTracks(pictures, ids, []);
  const main = layout.tracks[0];
  const [a, b] = main.clips;
  const bed = new AudioBuffer({ length: 12_000, sampleRate: 48_000 });
  bed.getChannelData(0).fill(0.125);
  const run = (muted: boolean) => {
    const plan = resolveVideoTracks(pictures, ids, [], {
      ...layout,
      tracks: [
        { ...main, clips: [a] },
        {
          hidden: true,
          muted,
          clips: [
            { ...b, start: 3, offset: 2, length: 2, speed: 2, volume: 0.5 },
          ],
        },
      ],
    });
    return mixEditAudio(audio, [], plan, 24, {
      soundtrack: null,
      effects: [{ cue: { ...cue, volume: 2 }, buffer: bed }],
    })?.getChannelData(0);
  };
  expect(run(false)?.[6010]).toBe(0.75);
  expect(run(false)?.[6009]).toBe(0.5);
  expect(run(true)?.[6010]).toBe(0.5);
});

test("a partial last frame stretches only the remaining sound and never reads the next cut", () => {
  const frames = Array.from({ length: 6 }, (_, frame) => ({
    clip: 0,
    frame,
    speed: 1,
  }));
  const { layout } = resolveVideoTracks([frames], ["a"], []);
  const lane = layout.tracks[0];
  const clip = lane.clips[0];
  const buffer = new AudioBuffer({ length: 12_000, sampleRate: 48_000 });
  const samples = buffer.getChannelData(0);
  samples[20] = 0.5;
  samples.fill(0.25, 8000, 10_000);
  samples.fill(1, 10_000);
  const mix = (
    length: number,
    offset: number,
    speed: number,
    tailTrim: number
  ) => {
    const plan = resolveVideoTracks([frames], ["a"], [], {
      ...layout,
      tracks: [
        { ...lane, clips: [{ ...clip, offset, length, speed, tailTrim }] },
      ],
    });
    return mixEditAudio(
      [{ first: 0, count: 6, buffer }],
      [],
      plan,
      24
    )?.getChannelData(0);
  };
  const fast = mix(3, 0, 2, 1);
  expect(fast?.[10]).toBe(0.5);
  expect(fast?.subarray(4000).every((s) => s === 0.25)).toBe(true);
  expect(mix(1, 4, 2, 1)?.every((s) => s === 0.25)).toBe(true);
  expect(mix(2, 4, 0.5, 0)?.at(-1)).toBe(0.25);
});
test("a moved frame at 29.97 fps fills every output sample without reading the next frame", () => {
  const fps = 30_000 / 1001;
  const frames = Array.from({ length: 3 }, (_, frame) => ({
    clip: 0,
    frame,
    speed: 1,
  }));
  const { layout } = resolveVideoTracks([frames], ["a"], []);
  const lane = layout.tracks[0];
  const buffer = new AudioBuffer({ length: 4805, sampleRate: 48_000 });
  buffer.getChannelData(0).fill(0.5, 1602, 3203);
  const plan = resolveVideoTracks([frames], ["a"], [], {
    ...layout,
    tracks: [{ ...lane, clips: [{ ...lane.clips[0], offset: 1, length: 1 }] }],
  });
  const out = mixEditAudio(
    [{ first: 0, count: 3, buffer }],
    [],
    plan,
    fps
  )?.getChannelData(0);
  expect(out?.length).toBe(1602);
  expect(out?.every((s) => s === 0.5)).toBe(true);
});
test("signed shifts and mutes are confined to their clip and never change the picture duration", () => {
  const fps = 24,
    per = 48_000 / fps;
  const buffer = new AudioBuffer({
    length: per * 4,
    sampleRate: 48_000,
    numberOfChannels: 2,
  });
  buffer.getChannelData(1)[per + 18] = 0.5;
  const spans = [
    { buffer, first: 0, count: 4 },
    { buffer, first: 4, count: 4 },
  ];
  const edit = { head: 0, tail: 0, points: [] };
  for (const offset of [-1, 0, 2]) {
    const out = mixClips(
      spans,
      [
        { ...edit, audioMuted: true },
        { ...edit, audioOffset: offset },
      ],
      fps
    );
    expect(out?.length).toBe(8 * per);
    expect(out?.getChannelData(1).indexOf(0.5)).toBe((5 + offset) * per + 18);
    expect(out?.getChannelData(0).some(Boolean)).toBe(false);
  }
  const clipped = mixClips(spans, [{ ...edit, audioOffset: 4 }, edit], fps);
  expect(clipped?.getChannelData(1).indexOf(0.5)).toBe(5 * per + 18);
  expect(
    mixClips(
      spans,
      spans.map(() => ({ ...edit, audioMuted: true })),
      fps
    )
  ).toBeNull();
});

test("effects can overlap on a silent reel and stop at the last video frame", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    length: 4000,
    numberOfChannels: 1,
  });
  buffer.getChannelData(0).fill(0.25);
  const mixed = mixRecordings(3, 24, {
    soundtrack: null,
    effects: [
      {
        cue: { ...cue, id: "a", startSeconds: 1 / 24, durationSeconds: 2 / 24 },
        buffer,
      },
      {
        cue: { ...cue, id: "b", startSeconds: 2 / 24, durationSeconds: 2 / 24 },
        buffer,
      },
    ],
  });
  expect(mixed?.length).toBe(6000);
  expect(mixed?.getChannelData(0)[1999]).toBe(0);
  expect(mixed?.getChannelData(0)[2000]).toBe(0.25);
  expect(mixed?.getChannelData(0)[5999]).toBe(0.5);
});

const cue: EditSoundCue = {
  id: "cue",
  media: {
    kind: "audio",
    assetId: "recording",
    mime: "audio/wav",
    size: 1,
    name: "Recording.wav",
    durationMs: 2000,
  },
  startSeconds: 0,
  sourceStartSeconds: 0,
  durationSeconds: 1,
  fadeInSeconds: 0,
  fadeOutSeconds: 0,
};
const edit = { head: 0, tail: 0, points: [] };

test("splitting through either fade or both, then saving and reopening, leaves every audio sample unchanged", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 5 * 48_000,
  });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (i % 43) / 43;
  }
  const plan = resolveVideoTracks([], [], []);
  for (const fps of [24, 30_000 / 1001]) {
    const sound: EditSequenceAudio = {
      version: 1,
      soundtrack: null,
      effects: [
        {
          ...cue,
          media: { ...cue.media, durationMs: 5000 },
          startSeconds: 1 / fps,
          sourceStartSeconds: 0.1,
          durationSeconds: 4,
          fadeInSeconds: 2,
          fadeOutSeconds: 3,
          volume: 0.6,
        },
      ],
    };
    const mix = (audio: EditSequenceAudio) =>
      mixRecordings(Math.ceil(5 * fps), fps, {
        soundtrack: null,
        effects: audio.effects.map((part) => ({ cue: part, buffer })),
      })?.getChannelData(0);
    const original = mix(sound);
    if (!original?.some(Boolean)) {
      throw new Error("Missing original mix");
    }
    let saved = sound;
    for (const [i, seconds] of [0.5, 1.5, 3].entries()) {
      const tracks = buildTimelineModel(plan, saved, fps).audio;
      const pieces = applyTimelineEdit(
        tracks,
        {
          type: "split",
          id: tracks[0].clips[i].id,
          frame: 1 + Math.round(seconds * fps),
          newId: `split-${i}`,
          fps,
        },
        true
      );
      const changed = serializeTimelineEdit(
        "audio",
        pieces,
        "Split",
        [],
        saved,
        fps
      );
      if (changed.kind !== "audio") {
        throw new Error("Expected an audio edit");
      }
      const reopened = readEditSequenceAudio(
        JSON.parse(JSON.stringify(changed.audio))
      );
      if (!reopened.ok) {
        throw new Error(reopened.error);
      }
      saved = reopened.audio;
      expect(saved.effects.length).toBe(i + 2);
      const actual = mix(saved);
      expect(actual?.length).toBe(original.length);
      expect(
        actual?.findIndex((value, index) => value !== original[index])
      ).toBe(-1);
    }
  }
});

test("a clip pulse delayed three output frames stays bounded to its clip", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 8000,
  });
  buffer.getChannelData(0)[17] = 0.5;
  const result = mixClips(
    [{ first: 0, count: 4, buffer }],
    [{ ...edit, audioOffset: 3 }],
    24
  );
  expect(result?.getChannelData(0).indexOf(0.5)).toBe(6017);
  expect(result?.length).toBe(8000);
});

test("cue placement and source slip select the second known pulse", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 6000,
  });
  buffer.getChannelData(0)[200] = 0.25;
  buffer.getChannelData(0)[2600] = 0.75;
  const result = mixRecordings(4, 24, {
    soundtrack: null,
    effects: [
      {
        cue: {
          ...cue,
          startSeconds: 2 / 24,
          sourceStartSeconds: 2000 / 48_000,
          durationSeconds: 1 / 24,
        },
        buffer,
      },
    ],
  });
  expect(result?.getChannelData(0).indexOf(0.75)).toBe(4600);
  expect(result?.getChannelData(0).includes(0.25)).toBe(false);
  expect(result?.getChannelData(0).filter(Boolean)).toHaveLength(1);
});

test("head trimming advances both starts and preserves the audible tail time", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 96_000,
  });
  buffer.getChannelData(0)[48_000] = 0.5;
  buffer.getChannelData(0)[71_999] = 0.25;
  const before = mixRecordings(48, 24, {
    soundtrack: null,
    effects: [
      {
        cue: {
          ...cue,
          startSeconds: 1,
          sourceStartSeconds: 0.5,
          durationSeconds: 1,
        },
        buffer,
      },
    ],
  });
  const after = mixRecordings(48, 24, {
    soundtrack: null,
    effects: [
      {
        cue: {
          ...cue,
          startSeconds: 1.25,
          sourceStartSeconds: 0.75,
          durationSeconds: 0.75,
        },
        buffer,
      },
    ],
  });
  expect(before?.getChannelData(0).indexOf(0.5)).toBe(72_000);
  expect(after?.getChannelData(0).indexOf(0.5)).toBe(72_000);
  expect(before?.getChannelData(0)[95_999]).toBe(0.25);
  expect(after?.getChannelData(0)[95_999]).toBe(0.25);
});

test("overlapping sources clamp once after every signed contribution is summed", () => {
  const positive = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  const negative = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  positive.getChannelData(0).fill(0.75);
  negative.getChannelData(0).fill(-0.75);
  const two = mixRecordings(1, 24, {
    soundtrack: positive,
    effects: [{ cue, buffer: positive }],
  });
  expect(two?.getChannelData(0)[1000]).toBe(1);
  const subtract = mixClips(
    [{ first: 0, count: 1, buffer: positive }],
    [edit],
    24,
    { soundtrack: positive, effects: [{ cue, buffer: negative }] }
  );
  expect(subtract?.getChannelData(0)[1000]).toBe(0.75);
  const lower = mixRecordings(1, 24, {
    soundtrack: negative,
    effects: [{ cue, buffer: negative }],
  });
  expect(lower?.getChannelData(0)[1000]).toBe(-1);
});

test("clip mute and soundtrack mute are independent and soundtrack begins at output zero", () => {
  const clip = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  const soundtrack = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  clip.getChannelData(0).fill(0.25);
  soundtrack.getChannelData(0).fill(0.5);
  const spans = [{ first: 0, count: 1, buffer: clip }];
  expect(
    mixClips(spans, [edit], 24, {
      soundtrack,
      effects: [],
    })?.getChannelData(0)[0]
  ).toBe(0.75);
  expect(
    mixClips(spans, [{ ...edit, audioMuted: true }], 24, {
      soundtrack,
      effects: [],
    })?.getChannelData(0)[0]
  ).toBe(0.5);
  expect(
    mixClips(spans, [edit], 24, {
      soundtrack: null,
      effects: [],
    })?.getChannelData(0)[0]
  ).toBe(0.25);
  expect(
    mixClips(spans, [{ ...edit, audioMuted: true }], 24, {
      soundtrack: null,
      effects: [],
    })
  ).toBeNull();
});

test("stereo keeps a right-only pulse and mono feeds all output channels", () => {
  const clip = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 3,
    length: 2000,
  });
  const stereo = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 2,
    length: 2000,
  });
  const mono = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  stereo.getChannelData(1)[700] = 0.5;
  mono.getChannelData(0).fill(0.125);
  const result = mixClips([{ first: 0, count: 1, buffer: clip }], [edit], 24, {
    soundtrack: mono,
    effects: [{ cue, buffer: stereo }],
  });
  expect(result?.numberOfChannels).toBe(3);
  expect(result?.getChannelData(0)[700]).toBe(0.125);
  expect(result?.getChannelData(1)[700]).toBe(0.625);
  expect(result?.getChannelData(2)[700]).toBe(0.125);
});

test("subframe recordings and a source excerpt ending mid-frame pad only the missing tail", () => {
  const short = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 13,
  });
  short.getChannelData(0).fill(0.5);
  const result = mixRecordings(1, 24, {
    soundtrack: null,
    effects: [{ cue: { ...cue, durationSeconds: 13 / 48_000 }, buffer: short }],
  });
  expect(result?.length).toBe(2000);
  expect(result?.getChannelData(0)[12]).toBe(0.5);
  expect(result?.getChannelData(0)[13]).toBe(0);
  expect(result?.getChannelData(0)[1999]).toBe(0);
  const tail = mixRecordings(1, 24, {
    soundtrack: null,
    effects: [
      {
        cue: {
          ...cue,
          sourceStartSeconds: 12 / 48_000,
          durationSeconds: 1 / 24,
        },
        buffer: short,
      },
    ],
  });
  expect(tail?.getChannelData(0)[0]).toBe(0.5);
  expect(tail?.getChannelData(0)[1]).toBe(0);
  expect(tail?.getChannelData(0).every(Number.isFinite)).toBe(true);
});

test("cropping picture does not move the cue fade-out", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 96_000,
  });
  buffer.getChannelData(0).fill(0.5);
  const result = mixRecordings(24, 24, {
    soundtrack: null,
    effects: [
      { cue: { ...cue, durationSeconds: 2, fadeOutSeconds: 0.5 }, buffer },
    ],
  });
  expect(result?.length).toBe(48_000);
  expect(result?.getChannelData(0)[47_999]).toBe(0.5);
});

test("missing source tail does not pull the saved fade earlier", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 24_000,
  });
  buffer.getChannelData(0).fill(0.5);
  const result = mixRecordings(24, 24, {
    soundtrack: null,
    effects: [
      { cue: { ...cue, durationSeconds: 1, fadeOutSeconds: 0.5 }, buffer },
    ],
  });
  expect(result?.getChannelData(0)[23_999]).toBe(0.5);
  expect(result?.getChannelData(0)[24_000]).toBe(0);
});

test("overlapping fade envelopes use the lower linear gain instead of their product", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 48_000,
  });
  buffer.getChannelData(0).fill(0.75);
  const result = mixRecordings(24, 24, {
    soundtrack: null,
    effects: [
      { cue: { ...cue, fadeInSeconds: 0.75, fadeOutSeconds: 0.75 }, buffer },
    ],
  });
  expect(result?.getChannelData(0)[0]).toBe(0);
  expect(result?.getChannelData(0)[12_000]).toBe(0.25);
  // At sample 24000, 23999 sample steps remain in the 36000-step release.
  expect(result?.getChannelData(0)[24_000]).toBeCloseTo(
    (0.75 * 23_999) / 36_000,
    6
  );
  expect(result?.getChannelData(0)[47_999]).toBe(0);
});

test("adjacent fractional-rate cues use known absolute sample boundaries without a gap or overlap", () => {
  const fps = 30_000 / 1001;
  const first = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  const second = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 2000,
  });
  first.getChannelData(0).fill(0.25);
  second.getChannelData(0).fill(0.5);
  const result = mixRecordings(3, fps, {
    soundtrack: null,
    effects: [
      {
        cue: {
          ...cue,
          startSeconds: 1001 / 30_000,
          durationSeconds: 1001 / 30_000,
        },
        buffer: first,
      },
      {
        cue: {
          ...cue,
          id: "next",
          startSeconds: 2002 / 30_000,
          durationSeconds: 1001 / 30_000,
        },
        buffer: second,
      },
    ],
  });
  expect(result?.length).toBe(4805);
  expect(result?.getChannelData(0)[1601]).toBe(0);
  expect(result?.getChannelData(0)[1602]).toBe(0.25);
  expect(result?.getChannelData(0)[3202]).toBe(0.25);
  expect(result?.getChannelData(0)[3203]).toBe(0.5);
  expect(result?.getChannelData(0)[4804]).toBe(0.5);
});

test("offscreen cues remain saved but contribute no fake waveform or audio beyond the picture", () => {
  const buffer = new AudioBuffer({
    sampleRate: 48_000,
    numberOfChannels: 1,
    length: 6000,
  });
  buffer.getChannelData(0).fill(0.5);
  const offscreen: EditSoundCue = {
    ...cue,
    startSeconds: 10,
    durationSeconds: 3 / 24,
  };
  const result = mixRecordings(3, 24, {
    soundtrack: null,
    effects: [{ cue: offscreen, buffer }],
  });
  expect(result?.length).toBe(6000);
  expect(result?.getChannelData(0).some(Boolean)).toBe(false);
  expect(offscreen.startSeconds).toBe(10);
  expect(offscreen.durationSeconds).toBe(3 / 24);
  expect(mixRecordings(0, 24, { soundtrack: buffer, effects: [] })).toBeNull();
});
