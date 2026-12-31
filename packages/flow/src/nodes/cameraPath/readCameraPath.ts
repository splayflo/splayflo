import { type CameraPath, isCameraTrajectory } from "@splayflo/models";
import { isRecord } from "@/utils/isRecord";

/**
 * A camera path out of node data or a wire's payload, or `undefined` when it
 * is not one fal would take: bad keyframes, or a duration that is not a whole
 * number of seconds.
 */
export function readCameraPath(value: unknown): CameraPath | undefined {
  if (!isRecord(value)) {
    return;
  }
  const { keyframes, duration } = value;
  if (
    !isCameraTrajectory(keyframes) ||
    typeof duration !== "number" ||
    !Number.isInteger(duration) ||
    duration <= 0
  ) {
    return;
  }
  return { keyframes, duration };
}
