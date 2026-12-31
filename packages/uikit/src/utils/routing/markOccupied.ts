import type { Point } from "@/utils/bezier";
import { AXIS_EPS } from "./constants";
import { occupancyKey } from "./occupancyKey";
import type { Occupancy } from "./types";

/** Record every axis-aligned segment of a route as taken by `owner`. */
export function markOccupied(
  occupancy: Occupancy,
  points: Point[],
  owner: string
): void {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const vertical = Math.abs(a.x - b.x) < AXIS_EPS;
    const horizontal = Math.abs(a.y - b.y) < AXIS_EPS;

    // Zero-length or diagonal: not a lane anyone can share.
    if (vertical === horizontal) {
      continue;
    }

    const coord = vertical ? a.x : a.y;
    const key = occupancyKey(vertical, coord);
    const span = vertical
      ? { coord, owner, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) }
      : { coord, owner, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) };
    const spans = occupancy.get(key);

    if (spans) {
      spans.push(span);
    } else {
      occupancy.set(key, [span]);
    }
  }
}
