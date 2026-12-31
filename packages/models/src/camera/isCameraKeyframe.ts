import type { CameraKeyframe } from "../types";
import { isRecord } from "../utils/isRecord";

/** Shape only: four numeric fields. The bounds are `cameraTrajectoryIssue`'s. */
export function isCameraKeyframe(value: unknown): value is CameraKeyframe {
  return (
    isRecord(value) &&
    typeof value.time === "number" &&
    typeof value.azimuth === "number" &&
    typeof value.elevation === "number" &&
    typeof value.distance === "number"
  );
}
