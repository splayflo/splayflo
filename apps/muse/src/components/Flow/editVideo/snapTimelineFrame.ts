import type { ClipEdge, SelectedClip, TimelineModel } from "./types";

/** Snap either side of a moving clip, or just the edge under the pointer.
 * All comparisons use the initial positions, never the transient ripple. */
export function snapTimelineFrame(
  frame: number,
  selected: SelectedClip,
  edge: ClipEdge | undefined,
  model: TimelineModel,
  playhead: number,
  tolerance: number
) {
  if (tolerance <= 0) {
    return frame;
  }
  const targets = [playhead, 0];
  for (const kind of ["video", "audio"] satisfies ("video" | "audio")[]) {
    for (const lane of model[kind]) {
      for (const clip of lane.clips) {
        if (kind === selected.kind && clip.id === selected.id) {
          continue;
        }
        targets.push(clip.start, clip.start + clip.length);
      }
    }
  }
  let distance = tolerance + 1;
  let snapped = frame;
  for (const target of targets) {
    const positions = edge ? [target] : [target, target - selected.clip.length];
    for (const position of positions) {
      const diff = Math.abs(position - frame);
      if (position >= 0 && diff < distance) {
        distance = diff;
        snapped = position;
      }
    }
  }
  return distance <= tolerance ? snapped : frame;
}
