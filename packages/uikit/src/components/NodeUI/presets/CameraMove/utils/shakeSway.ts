import { SHAKE_WAVES } from "../constants";

/** The largest sway a shake of `gain` reaches on each axis, in degrees. */
export function shakeSway(gain: number): {
  yaw: number;
  pitch: number;
  roll: number;
} {
  const peak = (waves: readonly (readonly [number, number, number])[]) =>
    gain * waves.reduce((sum, [amplitude]) => sum + Math.abs(amplitude), 0);
  return {
    yaw: peak(SHAKE_WAVES.yaw),
    pitch: peak(SHAKE_WAVES.pitch),
    roll: peak(SHAKE_WAVES.roll),
  };
}
