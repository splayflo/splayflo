import { KEYFRAME_FRAMES_PER_SECOND } from "@splayflo/models/contracts/constants";

/** The frame a keyframe lands on: its share of the clip, in frames of the fixed-rate video. */
export function keyframeFrameIndex(
  time: number,
  durationSeconds: number
): number {
  return Math.round(time * durationSeconds * KEYFRAME_FRAMES_PER_SECOND);
}
