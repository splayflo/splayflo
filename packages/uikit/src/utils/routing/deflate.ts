import type { Rect } from "./types";

/** Shrink a clearance box back to the bare card rect. */
export function deflate(b: Rect, p: number): Rect {
  return { x: b.x + p, y: b.y + p, w: b.w - 2 * p, h: b.h - 2 * p };
}
