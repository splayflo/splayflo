import type { CameraKeyframe } from "../types";
import { cameraTrajectoryIssue } from "./cameraTrajectoryIssue";
import { isCameraKeyframe } from "./isCameraKeyframe";

/** A keyframe list fal would accept as `camera_trajectory`. */
export function isCameraTrajectory(value: unknown): value is CameraKeyframe[] {
  return (
    Array.isArray(value) &&
    value.every(isCameraKeyframe) &&
    cameraTrajectoryIssue(value) === undefined
  );
}
