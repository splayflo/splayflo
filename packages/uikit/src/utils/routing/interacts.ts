import { AXIS_EPS, CLEARANCE_MARGIN, PAD } from "./constants";
import { rangeBounds } from "./rangeBounds";
import type { FreeRange, Member } from "./types";

/**
 * Could these two runs end up on top of each other? Only if they lie on the
 * same axis, overlap or touch along it, and could reach a common coordinate.
 *
 * "Reach" includes the card clearance a tight gap may borrow. Placement widens
 * the ranges by that much when a corridor does not fit, so two runs that meet
 * only after borrowing must still be grouped and kept apart: judged on the
 * unwidened ranges, a borrowing wire landed 3px from a pinned run.
 */
export function interacts(
  a: Member,
  ra: FreeRange,
  b: Member,
  rb: FreeRange
): boolean {
  if (a.vertical !== b.vertical) {
    return false;
  }

  // Touching counts: two runs meeting end to end on one line read as a single
  // wire, and two siblings turning opposite ways off one corner read as a fork
  // with no telling which way each goes.
  if (Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) < -AXIS_EPS) {
    return false;
  }

  const slack = PAD - CLEARANCE_MARGIN;
  const ba = rangeBounds(ra, slack);
  const bb = rangeBounds(rb, slack);

  return ba.lo <= bb.hi && bb.lo <= ba.hi;
}
