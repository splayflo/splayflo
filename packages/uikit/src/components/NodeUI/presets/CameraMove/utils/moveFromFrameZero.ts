import type { MoveValues } from "../CameraMove.types";

/**
 * `values` measured from frame 0's: the turns as differences, the zoom as a
 * ratio. Frame 0 is the start image whatever it holds, so this is what the
 * preview plays and the directions say. The shake is not relative.
 */
export function moveFromFrameZero(
  values: MoveValues,
  zero: MoveValues
): MoveValues {
  return {
    pan: values.pan - zero.pan,
    tilt: values.tilt - zero.tilt,
    roll: values.roll - zero.roll,
    zoom: values.zoom / zero.zoom,
    shake: values.shake,
  };
}
