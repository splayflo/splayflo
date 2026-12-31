import { ARC_WALK_SEGMENTS } from "./constants";
import { sampleCubicBezier } from "./sampleCubicBezier";
import type { CubicCurve, Point } from "./types";

/**
 * The point that sits `distance` px along the curve from its start, measured as
 * arc length rather than in bezier `t` (which crowds near the control points).
 * Distances outside the curve clamp to its endpoints.
 */
export function pointAtDistanceAlongCubic(
  curve: CubicCurve,
  distance: number
): Point {
  if (distance <= 0) {
    return curve.p0;
  }
  const samples = sampleCubicBezier(curve, ARC_WALK_SEGMENTS);
  let walked = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const from = samples[i - 1];
    const to = samples[i];
    if (!(from && to)) {
      continue;
    }
    const span = Math.hypot(to.x - from.x, to.y - from.y);
    if (walked + span >= distance) {
      const ratio = span === 0 ? 0 : (distance - walked) / span;
      return {
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      };
    }
    walked += span;
  }
  return curve.p1;
}
