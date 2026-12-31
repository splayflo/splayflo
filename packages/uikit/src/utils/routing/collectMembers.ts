import type { Point } from "@/utils/bezier";
import { AXIS_EPS } from "./constants";
import type { Member } from "./types";

/**
 * The interior runs of every route on one axis — the runs the spreader may
 * move. A route's first and last runs are its socket stubs and never qualify,
 * unless `withStubs` asks for every run, as obstacles for the other axis.
 */
export function collectMembers(
  routes: { points: Point[] }[],
  vertical: boolean,
  withStubs = false
): Member[] {
  const members: Member[] = [];
  const first = withStubs ? 0 : 1;
  const trim = withStubs ? 1 : 2;

  routes.forEach((r, route) => {
    for (let index = first; index < r.points.length - trim; index++) {
      const a = r.points[index];
      const b = r.points[index + 1];
      const isVertical = Math.abs(a.x - b.x) < AXIS_EPS;
      const isHorizontal = Math.abs(a.y - b.y) < AXIS_EPS;

      // Zero-length or diagonal: a run on neither axis.
      if (isVertical === isHorizontal || isVertical !== vertical) {
        continue;
      }

      members.push({
        route,
        index,
        vertical,
        coord: vertical ? a.x : a.y,
        lo: vertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x),
        hi: vertical ? Math.max(a.y, b.y) : Math.max(a.x, b.x),
      });
    }
  });

  return members;
}
