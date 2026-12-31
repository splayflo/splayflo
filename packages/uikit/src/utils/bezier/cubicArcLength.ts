import { ARC_WALK_SEGMENTS } from "./constants";
import { sampleCubicBezier } from "./sampleCubicBezier";
import type { CubicCurve } from "./types";

/** Arc length of a cubic, approximated by the same chords the walk uses. */
export function cubicArcLength(curve: CubicCurve): number {
  const samples = sampleCubicBezier(curve, ARC_WALK_SEGMENTS);
  let total = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const from = samples[i - 1];
    const to = samples[i];
    if (from && to) {
      total += Math.hypot(to.x - from.x, to.y - from.y);
    }
  }
  return total;
}
