import type { Rect } from "./types";

/** Does a horizontal segment at `y` spanning `xa..xb` cross any box interior? */
export function blockedH(
  y: number,
  xa: number,
  xb: number,
  boxes: Rect[]
): boolean {
  const lo = Math.min(xa, xb);
  const hi = Math.max(xa, xb);

  for (const b of boxes) {
    if (y > b.y && y < b.y + b.h && hi > b.x && lo < b.x + b.w) {
      return true;
    }
  }

  return false;
}
