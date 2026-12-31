import type { ClipEdit, EditSoundCue } from "@splayflo/flow";
import { type AudioSpan, EDIT_SAMPLE_RATE } from "./prepareEditAudio";
import { resolveEditSoundCue } from "./resolveEditSoundCue";
import type { VideoPlan } from "./resolveVideoTracks";
import type { PreparedEditSequenceAudio } from "./types";

/** Mix every source on the output clock and clamp only the complete sum. */
export function mixEditAudio(
  spans: readonly (AudioSpan | null)[],
  edits: readonly ClipEdit[],
  video: Pick<VideoPlan, "length" | "audible">,
  fps: number,
  sequence?: PreparedEditSequenceAudio
): AudioBuffer | null {
  const { length: frames, audible: sources } = video;
  const recordings = [
    ...(sequence?.effects.map((effect) => effect.buffer) ?? []),
  ];
  if (sequence?.soundtrack) {
    recordings.push(sequence.soundtrack);
  }
  const channels = sources.reduce(
    (max, { index }) =>
      Math.max(max, spans[index]?.buffer.numberOfChannels ?? 0),
    recordings.reduce(
      (max, buffer) => Math.max(max, buffer.numberOfChannels),
      0
    )
  );
  if (!(channels && frames)) {
    return null;
  }
  const mix = new AudioBuffer({
    numberOfChannels: channels,
    sampleRate: EDIT_SAMPLE_RATE,
    length: Math.max(1, Math.round((frames * EDIT_SAMPLE_RATE) / fps)),
  });
  const at = (frame: number) => Math.round((frame * EDIT_SAMPLE_RATE) / fps);
  const add = (
    buffer: AudioBuffer,
    start: number,
    sourceStart: number,
    length: number,
    volume = 1,
    speed = 1,
    sourceEnd = buffer.length,
    cue?: EditSoundCue
  ) => {
    if (speed <= 0 || sourceEnd <= 0 || length <= 0) {
      return;
    }
    const attack = Math.round(
      (cue?.fadeInRamp?.durationSeconds ?? cue?.fadeInSeconds ?? 0) *
        EDIT_SAMPLE_RATE
    );
    const release = Math.round(
      (cue?.fadeOutRamp?.durationSeconds ?? cue?.fadeOutSeconds ?? 0) *
        EDIT_SAMPLE_RATE
    );
    const attackOffset = Math.round(
      (cue?.fadeInRamp?.elapsedSeconds ?? 0) * EDIT_SAMPLE_RATE
    );
    const releaseOffset = Math.round(
      (cue?.fadeOutRamp?.elapsedSeconds ?? 0) * EDIT_SAMPLE_RATE
    );
    // Padding is the untouched zero tail. Fades use the full excerpt length,
    // before clipping either its source or its visible picture interval.
    const first = Math.max(0, -start, Math.ceil(-sourceStart / speed));
    const end = Math.min(
      length,
      mix.length - start,
      Math.ceil((Math.min(buffer.length, sourceEnd) - sourceStart) / speed)
    );
    for (let ch = 0; ch < channels; ch++) {
      const index = buffer.numberOfChannels === 1 ? 0 : ch;
      if (index >= buffer.numberOfChannels) {
        continue;
      }
      // Linear interpolation must never reach into the next shot.
      const source = buffer.getChannelData(index).subarray(0, sourceEnd);
      const target = mix.getChannelData(ch);
      for (let i = first; i < end; i++) {
        const gain = Math.min(
          1,
          attack ? (i + attackOffset) / attack : 1,
          release ? (length - 1 - i + releaseOffset) / release : 1
        );
        const position = sourceStart + i * speed;
        const sample = Math.floor(position);
        const value = source[sample];
        const fraction = position - sample;
        target[start + i] +=
          (value + ((source[sample + 1] ?? value) - value) * fraction) *
          gain *
          volume;
      }
    }
  };
  for (const { index, clip } of sources) {
    const span = spans[index];
    if (!span) {
      continue;
    }
    const start = at(clip.start);
    const delay = at(edits[index]?.audioOffset ?? 0);
    // The span was cut on the original sequence clock. At fractional
    // frame rates, its sample count can differ by one after a move.
    const sourceAt = (frame: number) =>
      at(span.first + frame) - at(span.first) - delay;
    const tailTrim = clip.tailTrim;
    const fullFrames = tailTrim ? clip.length - 1 : clip.length;
    const boundary = at(clip.start + fullFrames);
    const sourceStart = sourceAt(clip.offset);
    const sourceBoundary = sourceAt(clip.offset + fullFrames * clip.speed);
    if (fullFrames) {
      add(
        span.buffer,
        start,
        sourceStart,
        boundary - start,
        clip.volume,
        (sourceBoundary - sourceStart) / (boundary - start),
        sourceBoundary
      );
    }
    if (tailTrim) {
      // Only stretch the final partial step. Earlier transients stay on
      // their original clock and there is no silent gap before the cut.
      const remaining = at(clip.start + clip.length) - boundary;
      const end = sourceAt(clip.offset + clip.length * clip.speed - tailTrim);
      add(
        span.buffer,
        boundary,
        sourceBoundary,
        remaining,
        clip.volume,
        (end - sourceBoundary) / remaining,
        end
      );
    }
  }
  if (sequence?.soundtrack) {
    add(sequence.soundtrack, 0, 0, sequence.soundtrack.length);
  }
  for (const { cue, buffer } of sequence?.effects ?? []) {
    const resolved = resolveEditSoundCue(cue, fps);
    const start = at(resolved.startFrame);
    add(
      buffer,
      start,
      Math.round(resolved.sourceStartSeconds * EDIT_SAMPLE_RATE),
      at(resolved.startFrame + resolved.lengthFrames) - start,
      resolved.volume ?? 1,
      1,
      buffer.length,
      resolved
    );
  }
  for (let ch = 0; ch < channels; ch++) {
    const samples = mix.getChannelData(ch);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.max(-1, Math.min(1, samples[i]));
    }
  }
  return mix;
}
