import type { MoveKeyframe, MoveValues } from "../CameraMove.types";
import { START_VALUES } from "../constants";
import { easeMoveProgress } from "./easeMoveProgress";

function valuesOf(keyframe: MoveKeyframe): MoveValues {
  return {
    pan: keyframe.pan,
    tilt: keyframe.tilt,
    roll: keyframe.roll,
    zoom: keyframe.zoom,
    shake: keyframe.shake,
  };
}

function blend(from: number, to: number, fraction: number): number {
  return from + (to - from) * fraction;
}

/**
 * The keyframed values at `time` (a fraction of the shot), as stored: frame
 * 0's own values at the start; between keyframes the values travel by the
 * later keyframe's easing (the zoom by equal ratios, the guide's rule); after
 * the last keyframe the camera holds. What the preview plays is these values
 * measured from frame 0 (`moveFromFrameZero`).
 */
export function moveValuesAt(
  keyframes: readonly MoveKeyframe[],
  time: number
): MoveValues {
  const first = keyframes[0];
  if (first === undefined) {
    return { ...START_VALUES };
  }
  let from: MoveValues = valuesOf(first);
  let fromTime = first.time;
  for (const to of keyframes.slice(1)) {
    if (time <= to.time) {
      const span = to.time - fromTime;
      const fraction = easeMoveProgress(
        to.easing,
        span <= 0 ? 1 : Math.max(0, time - fromTime) / span
      );
      return {
        pan: blend(from.pan, to.pan, fraction),
        tilt: blend(from.tilt, to.tilt, fraction),
        roll: blend(from.roll, to.roll, fraction),
        zoom: from.zoom * (to.zoom / from.zoom) ** fraction,
        shake: blend(from.shake, to.shake, fraction),
      };
    }
    from = valuesOf(to);
    fromTime = to.time;
  }
  return from;
}
