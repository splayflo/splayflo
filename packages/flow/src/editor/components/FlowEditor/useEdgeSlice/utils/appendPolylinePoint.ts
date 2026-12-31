import type { Point } from "../types";

/**
 * Append candidate unless it is within minDistance of the last point.
 * Returns the SAME array reference when skipped so callers can cheaply
 * detect "nothing changed".
 */
export function appendPolylinePoint(
  points: Point[],
  candidate: Point,
  minDistance: number
): Point[] {
  const last = points.at(-1);
  if (last) {
    const dx = candidate.x - last.x;
    const dy = candidate.y - last.y;
    if (dx * dx + dy * dy < minDistance * minDistance) {
      return points;
    }
  }
  return [...points, candidate];
}
