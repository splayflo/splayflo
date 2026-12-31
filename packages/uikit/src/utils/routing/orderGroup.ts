import type { Point } from "@/utils/bezier";
import { LATTICE_EPS } from "./constants";
import { laneCrossings } from "./laneCrossings";
import { rangeBounds } from "./rangeBounds";
import type { FreeRange, Member } from "./types";

/**
 * The order a group is spread in, as indices into `members`. Runs on different
 * lanes keep the order the search gave them. Runs sharing a lane — where the
 * search said nothing — take whichever order crosses fewer of their turns.
 * On a tie the run with more room below goes lower: a run that cannot move
 * down, placed below one that can, makes the group infeasible and nothing
 * spreads. Then route order, so the result is deterministic.
 */
// Infinity minus Infinity is NaN, which a sort comparator must never return.
const compareRoom = (p: number, q: number): number => (p === q ? 0 : p - q);

export function orderGroup(
  members: Member[],
  routes: { points: Point[] }[],
  ranges: FreeRange[]
): number[] {
  const bounds = ranges.map((r) => rangeBounds(r, 0));

  return members
    .map((_, i) => i)
    .sort((i, j) => {
      const a = members[i];
      const b = members[j];

      if (Math.abs(a.coord - b.coord) >= LATTICE_EPS) {
        return a.coord - b.coord;
      }

      const pa = routes[a.route].points;
      const pb = routes[b.route].points;

      return (
        laneCrossings(a, pa, b, pb) - laneCrossings(b, pb, a, pa) ||
        compareRoom(bounds[i].lo, bounds[j].lo) ||
        compareRoom(bounds[i].hi, bounds[j].hi) ||
        a.route - b.route ||
        a.index - b.index
      );
    });
}
