import {
  CAMERA_TRAJECTORY_LIMITS,
  type CameraKeyframe,
} from "@splayflo/models";

/**
 * The path without keyframe `index`. Unchanged when the index is out of range
 * or the path would drop below fal's minimum.
 */
export function removeKeyframe(
  keyframes: readonly CameraKeyframe[],
  index: number
): readonly CameraKeyframe[] {
  if (
    keyframes.length <= CAMERA_TRAJECTORY_LIMITS.minKeyframes ||
    index < 0 ||
    index >= keyframes.length
  ) {
    return keyframes;
  }
  return keyframes.filter((_, at) => at !== index);
}
