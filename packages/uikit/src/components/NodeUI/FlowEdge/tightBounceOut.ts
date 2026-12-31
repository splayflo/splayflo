import * as ease from "d3-ease";

// d3's easeBounceOut first reaches the target (1) at t = 4/11; the bounces are
// the dips below 1 that follow, each shorter than the last.
const FIRST_PEAK = 4 / 11;

/**
 * A bounce-out easing with adjustable bounce depth.
 *
 * Keeps d3 `easeBounceOut`'s natural hop timing (each hop shorter than the last,
 * no dragged tail) but lets you make the bounces shallower. The initial rise to
 * the target is left untouched; after the first peak each dip below 1 is pulled
 * back toward 1 by `(1 - amp)`:
 *
 * - `amp = 1` → exactly `easeBounceOut` (full-depth bounce)
 * - `amp = 0` → no bounce (rises and holds at the target)
 * - `0 < amp < 1` → same hop timing, shallower dips
 *
 * Endpoints are exact for every `amp`: `f(0) = 0`, `f(1) = 1`.
 */
export function tightBounceOut(amp: number): (t: number) => number {
  return (t: number) => {
    const b = ease.easeBounceOut(t);
    if (t <= FIRST_PEAK) {
      return b;
    }
    return 1 - amp * (1 - b);
  };
}
