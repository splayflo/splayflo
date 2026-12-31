import { CORRIDOR } from "./constants";
import { occupancyKey } from "./occupancyKey";
import type { Occupancy } from "./types";

/**
 * Does an earlier route already run near this line, over this stretch?
 *
 * `self` is every key the asking edge owns — its own id and both its sockets —
 * so a route is never charged for a lane it reserved, nor for the approach to a
 * socket it is itself connecting to. Wires into one fan-in handle all reserve
 * that same approach; without this each would be charged for the others' copies
 * of the one lane none of them can avoid.
 *
 * "Near", not "on". Buckets are a corridor wide and a coordinate can sit
 * anywhere in one, so the two neighbouring buckets are checked too — a lane at
 * the top of one bucket is a corridor away from one at the bottom of the next.
 */
export function isOccupied(
  occupancy: Occupancy,
  vertical: boolean,
  coord: number,
  a: number,
  b: number,
  self?: ReadonlySet<string>
): boolean {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  for (const step of [-CORRIDOR, 0, CORRIDOR]) {
    const spans = occupancy.get(occupancyKey(vertical, coord + step));

    if (!spans) {
      continue;
    }

    for (const span of spans) {
      if (
        !self?.has(span.owner) &&
        Math.abs(span.coord - coord) < CORRIDOR &&
        span.lo < hi &&
        span.hi > lo
      ) {
        return true;
      }
    }
  }

  return false;
}
