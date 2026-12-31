import type { Rect } from "./types";

/** The axis-aligned rect a drag from `start` to `current` sweeps. */
export function rectFromPoints(
  start: { x: number; y: number },
  current: { x: number; y: number }
): Rect {
  return {
    x: Math.min(start.x, current.x),
    y: Math.min(start.y, current.y),
    width: Math.abs(current.x - start.x),
    height: Math.abs(current.y - start.y),
  };
}
