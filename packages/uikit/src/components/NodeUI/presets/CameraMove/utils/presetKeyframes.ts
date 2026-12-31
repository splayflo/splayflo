import type { MoveKeyframe, MovePreset } from "../CameraMove.types";
import { START_VALUES } from "../constants";

/** A preset laid out on a `length`-second shot: its seconds become fractions, past the end held to it. */
export function presetKeyframes(
  preset: MovePreset,
  length: number
): MoveKeyframe[] {
  return preset.keyframes.map((keyframe) => ({
    time:
      keyframe.seconds === "end" ? 1 : Math.min(1, keyframe.seconds / length),
    pan: keyframe.pan ?? START_VALUES.pan,
    tilt: keyframe.tilt ?? START_VALUES.tilt,
    roll: keyframe.roll ?? START_VALUES.roll,
    zoom: keyframe.zoom ?? START_VALUES.zoom,
    shake: keyframe.shake ?? START_VALUES.shake,
    easing: keyframe.easing,
    note: "",
  }));
}
