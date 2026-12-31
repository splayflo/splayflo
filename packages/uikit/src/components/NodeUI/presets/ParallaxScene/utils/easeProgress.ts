import type { ParallaxEasing } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Eased progress (0–1) at normalised time `u` of a pass `duration` seconds
 * long. Every curve starts at exactly 0 and ends at exactly 1, so no easing
 * changes the distance travelled.
 *
 * `cruise`: speed rises along a raised cosine for `ramp` seconds, holds, and
 * falls the same way; the position is that speed's integral, divided by the
 * total so it ends at 1. The ramp is held to half the pass.
 */
export function easeProgress(
  easing: ParallaxEasing,
  u: number,
  duration: number,
  ramp: number
): number {
  const t = Number.isFinite(u) ? Math.min(1, Math.max(0, u)) : 0;
  if (easing === "linear") {
    return t;
  }
  if (easing === "smooth") {
    return (1 - Math.cos(Math.PI * t)) / 2;
  }
  const d = duration > 0 ? duration : 1;
  const r = Math.min(Math.max(0, ramp), d / 2);
  if (r === 0) {
    return t;
  }
  // Each ramp covers half the distance a cruise of the same length would.
  const total = d - r;
  const rampDistance = (seconds: number) =>
    (seconds - (r / Math.PI) * Math.sin((Math.PI * seconds) / r)) / 2;
  const s = t * d;
  if (s <= r) {
    return rampDistance(s) / total;
  }
  if (s <= d - r) {
    return (r / 2 + (s - r)) / total;
  }
  return 1 - rampDistance(d - s) / total;
}
