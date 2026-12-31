import type { ClipEdit } from "@splayflo/flow";
import type { EditFrame } from "./buildEditTimeline";
import type { EditAudio } from "./readEditAudio";

export type AudioSpan = { first: number; count: number; buffer: AudioBuffer };
export const EDIT_SAMPLE_RATE = 48_000;

/** Keep sound on the continuous source clock, even when pictures are held or
 * skipped. */
export function prepareEditAudio(
  tracks: readonly { boundaries: readonly number[]; audio: EditAudio | null }[],
  frames: readonly EditFrame[],
  edits: readonly ClipEdit[],
  dropFinal: boolean,
  fps: number
): (AudioSpan | null)[] {
  const result: (AudioSpan | null)[] = tracks.map(() => null);
  const at = (frame: number) => Math.round((frame * EDIT_SAMPLE_RATE) / fps);
  let first = 0;
  while (first < frames.length) {
    const clip = frames[first].clip,
      { boundaries, audio } = tracks[clip];
    let end = first + 1;
    while (end < frames.length && frames[end].clip === clip) {
      end++;
    }
    if (audio) {
      const input = audio.buffer;
      const buffer = new AudioBuffer({
        sampleRate: EDIT_SAMPLE_RATE,
        numberOfChannels: input.numberOfChannels,
        length: Math.max(1, at(end) - at(first)),
      });
      const lastKept = Math.max(
        frames[end - 1].frame + 1,
        boundaries.length -
          1 -
          (edits[clip]?.tail ?? 0) -
          Number(dropFinal && end === frames.length)
      );
      const sourceAt = (tick: number) => {
        if (tick >= end) {
          return boundaries[lastKept];
        }
        const picture = frames[tick];
        // The first sample at a fractional frame boundary can be a fraction
        // of a sample before or after that tick. Do not shift every transient.
        return (
          picture.sourceTime +
          (at(tick) / EDIT_SAMPLE_RATE - tick / fps) * picture.speed
        );
      };
      for (let i = first; i < end; i++) {
        const next = i + 1;
        const from = (sourceAt(i) - audio.start) * input.sampleRate;
        const to = (sourceAt(next) - audio.start) * input.sampleRate;
        const length = at(next) - at(i),
          offset = at(i) - at(first),
          step = (to - from) / length;
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
          const src = input.getChannelData(ch),
            dst = buffer.getChannelData(ch);
          for (let j = 0; j < length; j++) {
            const pos = from + j * step,
              n = Math.floor(pos);
            if (n >= 0 && n < src.length) {
              dst[offset + j] =
                src[n] + ((src[n + 1] ?? src[n]) - src[n]) * (pos - n);
            }
          }
        }
      }
      result[clip] = { first, count: end - first, buffer };
    }
    first = end;
  }
  return result;
}
