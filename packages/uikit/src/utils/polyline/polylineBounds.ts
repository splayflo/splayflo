import type { Point } from "@/utils/bezier";
import type { PolylineBounds } from "./types";

const ZERO: PolylineBounds = { x: 0, y: 0, w: 0, h: 0 };

/**
 * The true bounding box of a route. The glow mask previously used an endpoint
 * AABB plus a bulge pad, which is too small for a wrap — a self-edge travels
 * around a card, outside the endpoint box, and the glow was clipped.
 */
export function polylineBounds(points: Point[]): PolylineBounds {
  if (points.length === 0) {
    return ZERO;
  }

  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;

  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }

  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
