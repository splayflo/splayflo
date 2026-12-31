import { CAMERA_TRAJECTORY_LIMITS } from "../constants";
import type { CameraKeyframe } from "../types";

const DEGREES_PER_TURN = 360;

/**
 * The first rule a trajectory breaks, as a sentence a person can act on, or
 * `undefined` when it keeps them all. The bounds are fal's. Strictly
 * increasing times are ours: fal only says the keyframes are ordered, and two
 * poses at one instant leave the path between them undefined.
 */
export function cameraTrajectoryIssue(
  keyframes: readonly CameraKeyframe[]
): string | undefined {
  const limits = CAMERA_TRAJECTORY_LIMITS;
  if (
    keyframes.length < limits.minKeyframes ||
    keyframes.length > limits.maxKeyframes
  ) {
    return `A camera path takes ${limits.minKeyframes} to ${limits.maxKeyframes} keyframes, not ${keyframes.length}`;
  }
  let travel = 0;
  let previous: CameraKeyframe | undefined;
  for (const [index, keyframe] of keyframes.entries()) {
    const label = `Keyframe ${index + 1}`;
    const { time, azimuth, elevation, distance } = keyframe;
    if (![time, azimuth, elevation, distance].every(Number.isFinite)) {
      return `${label} has a value that is not a number`;
    }
    if (time < limits.minTime || time > limits.maxTime) {
      return `${label} falls outside the clip`;
    }
    if (elevation < limits.minElevation || elevation > limits.maxElevation) {
      return `${label} is above ${limits.maxElevation}° or below ${limits.minElevation}°`;
    }
    if (distance <= limits.exclusiveMinDistance) {
      return `${label} has no distance from the subject`;
    }
    if (previous !== undefined) {
      if (time <= previous.time) {
        return `${label} does not come after keyframe ${index}`;
      }
      travel += Math.abs(azimuth - previous.azimuth);
    }
    previous = keyframe;
  }
  if (travel > limits.maxAzimuthTurns * DEGREES_PER_TURN) {
    return `A camera path turns at most ${limits.maxAzimuthTurns} times around the subject`;
  }
  return;
}
