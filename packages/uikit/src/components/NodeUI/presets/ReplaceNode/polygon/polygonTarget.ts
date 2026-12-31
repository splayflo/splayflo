import type { Point } from "@/components/NodeUI/presets/ReplaceNode/types";
export type PolygonTarget =
  | { kind: "vertex"; index: number }
  | { kind: "edge"; index: number; x: number; y: number }
  | { kind: "none" };
/** Screen-space ranges stay consistent as the source image changes size. */
export function polygonTarget(
  points: readonly Point[],
  point: Point,
  scale: number,
  coarse: boolean,
  previousVertex: number | null
): PolygonTarget {
  let index = -1,
    distance = Number.POSITIVE_INFINITY;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - point.x, p.y - point.y) * scale;
    if (d < distance) {
      index = i;
      distance = d;
    }
  });
  const enter = coarse ? 22 : 12,
    leave = coarse ? 22 : 12;
  if (previousVertex !== null && points[previousVertex]) {
    const p = points[previousVertex],
      previousDistance = Math.hypot(p.x - point.x, p.y - point.y) * scale;
    if (
      previousDistance <= leave &&
      (index === previousVertex ||
        distance > enter ||
        previousDistance - distance < 2)
    ) {
      return { kind: "vertex", index: previousVertex };
    }
  }
  if (index >= 0 && distance <= enter) {
    return { kind: "vertex", index };
  }
  let edge: PolygonTarget = { kind: "none" },
    closest = coarse ? 10 : 4;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = dx * dx + dy * dy,
      t = length
        ? Math.max(
            0,
            Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)
          )
        : 0,
      x = a.x + t * dx,
      y = a.y + t * dy,
      d = Math.hypot(point.x - x, point.y - y) * scale;
    if (d <= closest) {
      closest = d;
      edge = { kind: "edge", index: i, x, y };
    }
  });
  return edge;
}
