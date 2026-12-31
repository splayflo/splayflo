import { expect, test } from "bun:test";
import type { EditSequenceAudio } from "@splayflo/flow";
import { editAudioInRange } from "./editAudioInRange";

test("only cues with a frame in the mix need media, and extending the video brings them back", () => {
  const fps = 30_000 / 1001;
  const audio: EditSequenceAudio = {
    version: 1,
    soundtrack: null,
    effects: [29.49, 29.51, 30, 60].map((frame, i) => ({
      id: String(i),
      startSeconds: frame / fps,
      durationSeconds: 2,
      sourceStartSeconds: 0,
      fadeInSeconds: 0,
      fadeOutSeconds: 1,
      media: {
        kind: "audio",
        assetId: String(i),
        name: "effect",
        mime: "audio/wav",
        size: 5,
        durationMs: 2000,
      },
    })),
  };
  expect(editAudioInRange(audio, 30, fps).effects).toEqual([audio.effects[0]]);
  expect(editAudioInRange(audio, 31, fps).effects).toEqual(
    audio.effects.slice(0, 3)
  );
  expect(editAudioInRange(audio, 61, fps)).toBe(audio);
  expect(
    editAudioInRange(
      { ...audio, soundtrack: { media: audio.effects[0].media, muted: false } },
      0,
      fps
    )
  ).toEqual({ version: 1, soundtrack: null, effects: [] });
});
