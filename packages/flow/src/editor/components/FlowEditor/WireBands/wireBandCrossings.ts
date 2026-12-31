import type {
  EdgeGeometry,
  Point,
} from "@/editor/components/FlowEditor/useEdgeSlice/types";

export type BandCrossing = Point & { edgeId: string; progress: number };

/** Intersect the visible path; progress preserves waypoint order after a bend. */
export function wireBandCrossings(
  geometry: EdgeGeometry,
  from: Point,
  to: Point
): BandCrossing[] {
  const result: BandCrossing[] = [];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  for (const [edgeId, points] of geometry) {
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      if (!(a && b)) {
        continue;
      }
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const denominator = dx * ey - dy * ex;
      if (Math.abs(denominator) < 0.000_001) {
        continue;
      }
      const ax = a.x - from.x;
      const ay = a.y - from.y;
      const t = (ax * ey - ay * ex) / denominator;
      const u = (ax * dy - ay * dx) / denominator;
      if (t < 0 || t > 1 || u < 0 || u > 1) {
        continue;
      }
      result.push({
        edgeId,
        x: from.x + t * dx,
        y: from.y + t * dy,
        progress: i - 1 + u,
      });
      break;
    }
  }
  return result.sort((a, b) => a.y - b.y || a.edgeId.localeCompare(b.edgeId));
}
