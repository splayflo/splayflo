import {
  DOUBLE_TAP_MAX_DELAY_MS,
  DOUBLE_TAP_MAX_DISTANCE_PX,
} from "./constants";
import type { Tap } from "./types";

/** Whether `next` closes a double-tap opened by `previous`. */
export function isDoubleTap(previous: Tap | null, next: Tap): boolean {
  if (!previous) {
    return false;
  }
  return (
    next.time - previous.time <= DOUBLE_TAP_MAX_DELAY_MS &&
    Math.hypot(next.x - previous.x, next.y - previous.y) <=
      DOUBLE_TAP_MAX_DISTANCE_PX
  );
}
