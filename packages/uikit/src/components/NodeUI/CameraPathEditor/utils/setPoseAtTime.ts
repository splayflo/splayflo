import {
  CAMERA_TRAJECTORY_LIMITS,
  type CameraKeyframe,
} from "@splayflo/models";
import type { CameraPose } from "@/components/NodeUI/CameraPathEditor/types";
import { keyframeIndexAt } from "./keyframeIndexAt";

/**
 * Puts `pose` at `time`: onto the keyframe already there, or into a new one
 * in time order. `undefined` when a new keyframe would pass fal's limit.
 */
export function setPoseAtTime(
  keyframes: readonly CameraKeyframe[],
  time: number,
  pose: CameraPose
): { keyframes: CameraKeyframe[]; index: number } | undefined {
  const index = keyframeIndexAt(keyframes, time);
  if (index !== -1) {
    return {
      keyframes: keyframes.map((keyframe, at) =>
        at === index
          ? {
              time: keyframe.time,
              azimuth: pose.azimuth,
              elevation: pose.elevation,
              distance: pose.distance,
            }
          : keyframe
      ),
      index,
    };
  }
  if (keyframes.length >= CAMERA_TRAJECTORY_LIMITS.maxKeyframes) {
    return;
  }
  const later = keyframes.findIndex((keyframe) => keyframe.time > time);
  const at = later === -1 ? keyframes.length : later;
  return {
    keyframes: [
      ...keyframes.slice(0, at),
      {
        time,
        azimuth: pose.azimuth,
        elevation: pose.elevation,
        distance: pose.distance,
      },
      ...keyframes.slice(at),
    ],
    index: at,
  };
}
