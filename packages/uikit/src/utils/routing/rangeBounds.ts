import type { FreeRange } from "./types";

/**
 * The interval a member may occupy, borrowing `slack` of each card's
 * clearance. The neighbour-run bounds are never relaxed.
 */
export function rangeBounds(
  r: FreeRange,
  slack: number
): { lo: number; hi: number } {
  return {
    lo: Math.max(r.cardLo - slack, r.runLo),
    hi: Math.min(r.cardHi + slack, r.runHi),
  };
}
