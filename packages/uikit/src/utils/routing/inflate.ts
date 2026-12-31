import type { Rect } from "./types";

/** Grow a card rect into its clearance box. */
export function inflate(b: Rect, p: number): Rect {
  return { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };
}
