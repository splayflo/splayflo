import { CLEARANCE_MARGIN, CORRIDOR, PAD, SPACING_STEPS } from "./constants";
import { rangeBounds } from "./rangeBounds";
import { separate } from "./separate";
import { spacingEnvelope } from "./spacingEnvelope";
import type { FreeRange } from "./types";

/**
 * Positions for an ordered group: `CORRIDOR` apart wherever the cards'
 * clearance allows, with the least movement. When it does not, the clearance
 * may be borrowed down to `CLEARANCE_MARGIN` off the card — exactly what the
 * old spreader allowed — and the spacing shrinks to the widest that fits. A
 * group that cannot be placed even at zero spacing is left where it is.
 *
 * The least-movement positions keep the spacing, and so do both edges of the
 * envelope; clamping one into the other takes the middle of three spaced
 * sequences, which is spaced too.
 */
export function placeGroup(
  desired: number[],
  ranges: FreeRange[],
  before: number[][]
): number[] {
  let bounds = ranges.map((r) => rangeBounds(r, 0));
  let gap = CORRIDOR;
  let env = spacingEnvelope(bounds, before, gap);

  if (!env) {
    bounds = ranges.map((r) => rangeBounds(r, PAD - CLEARANCE_MARGIN));
    env = spacingEnvelope(bounds, before, gap);
  }

  if (!env) {
    let ok = 0;
    let bad = CORRIDOR;

    for (let step = 0; step < SPACING_STEPS; step++) {
      const mid = (ok + bad) / 2;

      if (spacingEnvelope(bounds, before, mid)) {
        ok = mid;
      } else {
        bad = mid;
      }
    }

    gap = ok;
    env = spacingEnvelope(bounds, before, gap);
  }

  if (!env) {
    return desired;
  }

  const { lo, hi } = env;

  return separate(desired, before, gap).map((v, k) =>
    Math.max(lo[k], Math.min(hi[k], v))
  );
}
