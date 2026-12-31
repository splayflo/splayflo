import type {
  CameraPose,
  Vec3,
} from "@/components/NodeUI/CameraPathEditor/types";
import { unwrapAzimuth } from "./unwrapAzimuth";

const DEGREES_PER_RADIAN = 180 / Math.PI;

/** Below this horizontal reach the camera is over a pole and has no azimuth. */
const POLE_EPSILON = 1e-9;

/**
 * The azimuth and elevation of a camera at `point`, the inverse of
 * `posePosition`. The azimuth is unwrapped toward `referenceAzimuth`, and over
 * a pole, where it has none, the reference is kept.
 */
export function directionPose(
  point: Vec3,
  referenceAzimuth: number
): Pick<CameraPose, "azimuth" | "elevation"> {
  const length = Math.hypot(point.x, point.y, point.z);
  if (length === 0) {
    return { azimuth: referenceAzimuth, elevation: 0 };
  }
  const elevation =
    Math.asin(Math.min(1, Math.max(-1, point.y / length))) * DEGREES_PER_RADIAN;
  if (Math.hypot(point.x, point.z) < POLE_EPSILON * length) {
    return { azimuth: referenceAzimuth, elevation };
  }
  const azimuth = Math.atan2(point.x, point.z) * DEGREES_PER_RADIAN;
  return { azimuth: unwrapAzimuth(azimuth, referenceAzimuth), elevation };
}
