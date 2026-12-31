import type { MoveValues } from "../CameraMove.types";
import {
  EDGE_CHECK_ASPECTS,
  EDGE_CHECK_SAMPLES_PER_SIDE,
  PREVIEW_LENS_SHORT_SIDE_DEG,
} from "../constants";
import { shakeSway } from "./shakeSway";

const DEG = Math.PI / 180;

/**
 * How far from the lens, in degrees, the start image's farthest edge point
 * turns at these values, with the shake's largest sway added to the pan and
 * tilt, for the worst of the checked frame shapes. Roll and zoom do not move
 * a point off the lens axis, so they do not count.
 */
export function maxEdgeAngle(
  values: Pick<MoveValues, "pan" | "tilt" | "shake">
): number {
  const sway = shakeSway(values.shake);
  const yaw = (Math.abs(values.pan) + sway.yaw) * DEG;
  const pitch = (Math.abs(values.tilt) + sway.pitch) * DEG;
  // The lens axis after the turn; x right, y down, z forward (`previewMatrix`).
  const axis = [
    Math.sin(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const short = Math.tan((PREVIEW_LENS_SHORT_SIDE_DEG / 2) * DEG);
  let widest = 0;
  for (const aspect of EDGE_CHECK_ASPECTS) {
    const halfWidth = aspect >= 1 ? short * aspect : short;
    const halfHeight = aspect >= 1 ? short : short / aspect;
    const corners = [
      [-halfWidth, -halfHeight],
      [halfWidth, -halfHeight],
      [halfWidth, halfHeight],
      [-halfWidth, halfHeight],
    ];
    for (const [index, from] of corners.entries()) {
      const to = corners[(index + 1) % corners.length];
      if (from === undefined || to === undefined) {
        continue;
      }
      for (let step = 0; step <= EDGE_CHECK_SAMPLES_PER_SIDE; step += 1) {
        const share = step / EDGE_CHECK_SAMPLES_PER_SIDE;
        const x = from[0] + (to[0] - from[0]) * share;
        const y = from[1] + (to[1] - from[1]) * share;
        const cos =
          (x * (axis[0] ?? 0) + y * (axis[1] ?? 0) + (axis[2] ?? 1)) /
          Math.hypot(x, y, 1);
        widest = Math.max(
          widest,
          Math.acos(Math.min(1, Math.max(-1, cos))) / DEG
        );
      }
    }
  }
  return widest;
}
