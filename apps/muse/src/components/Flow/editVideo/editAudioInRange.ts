import type { EditSequenceAudio } from "@splayflo/flow";
import { resolveEditSoundCue } from "./resolveEditSoundCue";

/** Audio beyond the last picture stays in the document, outside the decode
 * request. Use the mixer's frame rounding and keep partially audible cues whole. */
export function editAudioInRange(
  audio: EditSequenceAudio,
  frames: number,
  fps: number
): EditSequenceAudio {
  const effects = audio.effects.filter(
    (cue) => resolveEditSoundCue(cue, fps).startFrame < frames
  );
  const soundtrack = frames ? audio.soundtrack : null;
  return effects.length === audio.effects.length &&
    soundtrack === audio.soundtrack
    ? audio
    : { ...audio, soundtrack, effects };
}
