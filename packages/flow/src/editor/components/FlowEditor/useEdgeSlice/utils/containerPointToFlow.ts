import type { Point, SliceViewport } from "../types";

/** Convert a container-relative screen point into flow coordinates. */
export function containerPointToFlow(
  point: Point,
  viewport: SliceViewport
): Point {
  return {
    x: (point.x - viewport.x) / viewport.zoom,
    y: (point.y - viewport.y) / viewport.zoom,
  };
}
