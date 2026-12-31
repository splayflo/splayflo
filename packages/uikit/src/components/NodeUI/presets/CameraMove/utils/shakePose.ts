import type { MovePose } from "../CameraMove.types";
import { SHAKE_CYCLE_SECONDS, SHAKE_WAVES } from "../constants";

/**
 * The guide's handheld sway at `seconds` into a `length`-second loop, `gain`
 * times as strong; rotation only, since moving the camera needs depth. Its
 * waves keep the guide's own pace at every length: each fits a whole number
 * of the rig's 4.7 s cycles into the loop, so the loop has no seam.
 */
export function shakePose(
  seconds: number,
  length: number,
  gain: number
): MovePose {
  const cycles = Math.max(1, Math.round(length / SHAKE_CYCLE_SECONDS));
  const omega = (2 * Math.PI * cycles) / length;
  const sway = (waves: readonly (readonly [number, number, number])[]) =>
    gain *
    waves.reduce(
      (sum, [amplitude, multiple, phase]) =>
        sum + amplitude * Math.sin(omega * multiple * seconds + phase),
      0
    );
  return {
    yaw: sway(SHAKE_WAVES.yaw),
    pitch: sway(SHAKE_WAVES.pitch),
    roll: sway(SHAKE_WAVES.roll),
    zoom: 1,
  };
}
