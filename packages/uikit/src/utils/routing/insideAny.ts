import type { Rect } from "./types";

/**
 * Strict interior only. A point exactly on a boundary is FREE — socket centres
 * sit on the card rim, so treating the boundary as occupied would reject every
 * route at its own first vertex. Riding an inflated boundary is also how a wire
 * keeps exactly PAD clearance.
 */
export function insideAny(x: number, y: number, boxes: Rect[]): boolean {
  for (const b of boxes) {
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) {
      return true;
    }
  }

  return false;
}
