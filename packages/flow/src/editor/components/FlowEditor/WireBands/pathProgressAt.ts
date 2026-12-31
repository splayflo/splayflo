import type { Point } from "@/editor/components/FlowEditor/useEdgeSlice/types";

/** Nearest location on a sampled wire, in the same units as a crossing. */
export function pathProgressAt(points: readonly Point[], point: Point): number {
  let best = Number.POSITIVE_INFINITY;
  let progress = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!(a && b)) {
      continue;
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)
          );
    const distance =
      (point.x - a.x - t * dx) ** 2 + (point.y - a.y - t * dy) ** 2;
    if (distance < best) {
      best = distance;
      progress = i - 1 + t;
    }
  }
  return progress;
}
