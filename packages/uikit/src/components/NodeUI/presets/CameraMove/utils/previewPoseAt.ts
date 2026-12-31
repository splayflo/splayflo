import type { MoveKeyframe, MovePose } from "../CameraMove.types";
import { START_VALUES } from "../constants";
import { moveFromFrameZero } from "./moveFromFrameZero";
import { moveValuesAt } from "./moveValuesAt";
import { shakePose } from "./shakePose";

/**
 * The preview's camera `seconds` into a `length`-second shot: the keyframed
 * turn and zoom measured from frame 0 (frame 0 is the start image whatever it
 * holds), plus the shake's sway.
 */
export function previewPoseAt(
  keyframes: readonly MoveKeyframe[],
  length: number,
  seconds: number
): MovePose {
  const values = moveFromFrameZero(
    moveValuesAt(keyframes, length > 0 ? seconds / length : 0),
    keyframes[0] ?? START_VALUES
  );
  const sway = shakePose(seconds, length, values.shake);
  return {
    yaw: values.pan + sway.yaw,
    pitch: values.tilt + sway.pitch,
    roll: values.roll + sway.roll,
    zoom: values.zoom,
  };
}
