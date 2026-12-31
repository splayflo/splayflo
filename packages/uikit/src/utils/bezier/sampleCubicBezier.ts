import type { CubicCurve, Point } from "./types";

/** Sample a cubic bezier into segments + 1 evenly-spaced-in-t points. */
export function sampleCubicBezier(
  curve: CubicCurve,
  segments: number
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const e = t * t * t;
    points.push({
      x: a * curve.p0.x + b * curve.c1.x + c * curve.c2.x + e * curve.p1.x,
      y: a * curve.p0.y + b * curve.c1.y + c * curve.c2.y + e * curve.p1.y,
    });
  }
  return points;
}
