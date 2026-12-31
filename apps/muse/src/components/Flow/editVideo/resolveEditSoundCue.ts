import type { EditSoundCue } from "@splayflo/flow";
import type { ResolvedEditSoundCue } from "./types";

/** Resolve seconds once without cropping or rewriting the saved cue. */
export function resolveEditSoundCue(
  cue: EditSoundCue,
  fps: number
): ResolvedEditSoundCue {
  const startFrame = Math.max(0, Math.round(cue.startSeconds * fps));
  const lengthFrames = Math.max(1, Math.round(cue.durationSeconds * fps));
  const durationSeconds = lengthFrames / fps;
  return {
    ...cue,
    startFrame,
    lengthFrames,
    durationSeconds,
    fadeInSeconds: Math.min(cue.fadeInSeconds, durationSeconds),
    fadeOutSeconds: Math.min(cue.fadeOutSeconds, durationSeconds),
  };
}
