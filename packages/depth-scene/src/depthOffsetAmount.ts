import { DEPTH_STRENGTH_LIMIT, MAX_DEPTH_DISPLACEMENT } from "./constants";

/** The nearest surface's largest shift, as a share of the picture, for a depth strength. */
export function depthOffsetAmount(strength: number): number {
  if (!Number.isFinite(strength)) {
    return 0;
  }
  const clamped = Math.min(DEPTH_STRENGTH_LIMIT, Math.max(0, strength));
  return (clamped / 100) * MAX_DEPTH_DISPLACEMENT;
}
