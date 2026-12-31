import type { Rect } from "./types";

/** Does a vertical segment at `x` spanning `ya..yb` cross any box interior? */
export function blockedV(
  x: number,
  ya: number,
  yb: number,
  boxes: Rect[]
): boolean {
  const lo = Math.min(ya, yb);
  const hi = Math.max(ya, yb);

  for (const b of boxes) {
    if (x > b.x && x < b.x + b.w && hi > b.y && lo < b.y + b.h) {
      return true;
    }
  }

  return false;
}
