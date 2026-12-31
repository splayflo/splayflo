import type { Point } from "@/utils/bezier";

/** Walk `distance` along a segment list. Clamped at both ends. */
export function pointAtDistanceAlongPolyline(
  points: Point[],
  distance: number
): Point | null {
  if (points.length === 0) {
    return null;
  }

  if (distance <= 0) {
    return points[0];
  }

  let remaining = distance;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);

    if (remaining <= len) {
      const u = len === 0 ? 0 : remaining / len;

      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }

    remaining -= len;
  }

  return points.at(-1) ?? null;
}
