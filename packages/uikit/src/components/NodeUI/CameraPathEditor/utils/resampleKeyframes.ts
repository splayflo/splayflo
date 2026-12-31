import {
  CAMERA_TRAJECTORY_LIMITS,
  type CameraKeyframe,
} from "@splayflo/models";
import { interpolatePose } from "./interpolatePose";

/**
 * `count` keyframes spread evenly over the whole clip, each posed where the
 * current path is at its time. The count is held to fal's limits.
 */
export function resampleKeyframes(
  keyframes: readonly CameraKeyframe[],
  count: number
): CameraKeyframe[] {
  const total = Math.min(
    CAMERA_TRAJECTORY_LIMITS.maxKeyframes,
    Math.max(CAMERA_TRAJECTORY_LIMITS.minKeyframes, Math.round(count))
  );
  return Array.from({ length: total }, (_, index) => {
    const time = index / (total - 1);
    return { time, ...interpolatePose(keyframes, time) };
  });
}
