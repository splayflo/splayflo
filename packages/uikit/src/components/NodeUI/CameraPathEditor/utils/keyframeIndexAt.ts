import type { CameraKeyframe } from "@splayflo/models";
import { KEYFRAME_TIME_TOLERANCE } from "@/components/NodeUI/CameraPathEditor/constants";

/** The keyframe the playhead sits on, or -1 between keyframes. */
export function keyframeIndexAt(
  keyframes: readonly CameraKeyframe[],
  time: number
): number {
  return keyframes.findIndex(
    (keyframe) => Math.abs(keyframe.time - time) <= KEYFRAME_TIME_TOLERANCE
  );
}
