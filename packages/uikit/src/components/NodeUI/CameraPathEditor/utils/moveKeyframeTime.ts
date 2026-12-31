import {
  CAMERA_TRAJECTORY_LIMITS,
  type CameraKeyframe,
} from "@splayflo/models";
import { MIN_KEYFRAME_GAP } from "@/components/NodeUI/CameraPathEditor/constants";

/**
 * Keyframe `index` moved toward `time`, held inside the clip and at least
 * `MIN_KEYFRAME_GAP` from its neighbours, so a drag never reorders the path.
 * A keyframe already wedged closer than that stays where it is.
 */
export function moveKeyframeTime(
  keyframes: readonly CameraKeyframe[],
  index: number,
  time: number
): readonly CameraKeyframe[] {
  const current = keyframes[index];
  if (current === undefined) {
    return keyframes;
  }
  const previous = keyframes[index - 1];
  const next = keyframes[index + 1];
  const earliest =
    previous === undefined
      ? CAMERA_TRAJECTORY_LIMITS.minTime
      : previous.time + MIN_KEYFRAME_GAP;
  const latest =
    next === undefined
      ? CAMERA_TRAJECTORY_LIMITS.maxTime
      : next.time - MIN_KEYFRAME_GAP;
  if (earliest > latest) {
    return keyframes;
  }
  const moved = Math.min(latest, Math.max(earliest, time));
  return keyframes.map((keyframe, at) =>
    at === index ? { ...keyframe, time: moved } : keyframe
  );
}
