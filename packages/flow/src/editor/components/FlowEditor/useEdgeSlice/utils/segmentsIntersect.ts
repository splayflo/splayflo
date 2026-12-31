import type { Point } from "../types";

function cross(origin: Point, a: Point, b: Point): number {
  return (
    (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x)
  );
}

function withinBounds(start: Point, point: Point, end: Point): boolean {
  return (
    Math.min(start.x, end.x) <= point.x &&
    point.x <= Math.max(start.x, end.x) &&
    Math.min(start.y, end.y) <= point.y &&
    point.y <= Math.max(start.y, end.y)
  );
}

/** True when segment a1–a2 intersects segment b1–b2, including endpoint touches and collinear overlap. */
export function segmentsIntersect(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point
): boolean {
  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);

  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  if (d1 === 0 && withinBounds(a1, b1, a2)) {
    return true;
  }
  if (d2 === 0 && withinBounds(a1, b2, a2)) {
    return true;
  }
  if (d3 === 0 && withinBounds(b1, a1, b2)) {
    return true;
  }
  return d4 === 0 && withinBounds(b1, a2, b2);
}
