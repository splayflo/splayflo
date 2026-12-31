import type { CameraKeyframe } from "@splayflo/models";
import { DEFAULT_CAMERA_POSE } from "@/components/NodeUI/CameraPathEditor/constants";
import type { CameraPose } from "@/components/NodeUI/CameraPathEditor/types";

function poseOf(keyframe: CameraKeyframe): CameraPose {
  return {
    azimuth: keyframe.azimuth,
    elevation: keyframe.elevation,
    distance: keyframe.distance,
  };
}

function blend(from: number, to: number, fraction: number): number {
  return from + (to - from) * fraction;
}

/**
 * The pose at normalized `time`. Before the first keyframe the first pose
 * holds, after the last the last pose holds (fal's rule), and between two
 * keyframes the pose blends in a straight line. fal does not publish how it
 * blends, so between keyframes this is the stage's preview, not the clip.
 */
export function interpolatePose(
  keyframes: readonly CameraKeyframe[],
  time: number
): CameraPose {
  const first = keyframes[0];
  if (first === undefined) {
    return { ...DEFAULT_CAMERA_POSE };
  }
  if (time <= first.time) {
    return poseOf(first);
  }
  for (let index = 1; index < keyframes.length; index += 1) {
    const from = keyframes[index - 1];
    const to = keyframes[index];
    if (from === undefined || to === undefined || time > to.time) {
      continue;
    }
    const span = to.time - from.time;
    const fraction = span <= 0 ? 1 : (time - from.time) / span;
    return {
      azimuth: blend(from.azimuth, to.azimuth, fraction),
      elevation: blend(from.elevation, to.elevation, fraction),
      distance: blend(from.distance, to.distance, fraction),
    };
  }
  return poseOf(keyframes.at(-1) ?? first);
}
