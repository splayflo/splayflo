import type {
  CameraPose,
  Vec3,
} from "@/components/NodeUI/CameraPathEditor/types";

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * Where the camera sits for `pose` on the stage: the subject at the origin
 * facing +z, `unit` stage units per unit of distance. Azimuth 0 is straight in
 * front; positive azimuth swings toward +x, the front camera's right.
 */
export function posePosition(
  pose: Pick<CameraPose, "azimuth" | "elevation" | "distance">,
  unit: number
): Vec3 {
  const radius = pose.distance * unit;
  const azimuth = pose.azimuth * RADIANS_PER_DEGREE;
  const elevation = pose.elevation * RADIANS_PER_DEGREE;
  const horizontal = radius * Math.cos(elevation);
  return {
    x: horizontal * Math.sin(azimuth),
    y: radius * Math.sin(elevation),
    z: horizontal * Math.cos(azimuth),
  };
}
