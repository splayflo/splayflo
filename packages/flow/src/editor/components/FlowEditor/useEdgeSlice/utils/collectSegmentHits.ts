import type { EdgeGeometry, Point } from "../types";
import { segmentsIntersect } from "./segmentsIntersect";

/** Ids of every edge whose sampled polyline the segment segStart–segEnd crosses. */
export function collectSegmentHits(
  geometry: EdgeGeometry,
  segStart: Point,
  segEnd: Point
): string[] {
  const hits: string[] = [];
  for (const [edgeId, polyline] of geometry) {
    for (let i = 0; i < polyline.length - 1; i += 1) {
      const a = polyline[i];
      const b = polyline[i + 1];
      if (a && b && segmentsIntersect(segStart, segEnd, a, b)) {
        hits.push(edgeId);
        break;
      }
    }
  }
  return hits;
}
