import { CLEARANCE_MARGIN, PAD } from "./constants";
import { interacts } from "./interacts";
import { rangeBounds } from "./rangeBounds";
import type { FreeRange, Member } from "./types";

/**
 * For each member of an ordered group, the earlier members it must keep its
 * distance from: those it could collide with. Two members that cannot move
 * even with the clearance borrowed constrain nothing — neither can give way.
 */
export function separationPairs(
  members: Member[],
  ranges: FreeRange[]
): number[][] {
  const fixed = ranges.map((r) => {
    const b = rangeBounds(r, PAD - CLEARANCE_MARGIN);
    return b.lo === b.hi;
  });

  return members.map((b, j) => {
    const before: number[] = [];

    for (let i = 0; i < j; i++) {
      if (
        !(fixed[i] && fixed[j]) &&
        interacts(members[i], ranges[i], b, ranges[j])
      ) {
        before.push(i);
      }
    }

    return before;
  });
}
