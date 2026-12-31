import type { DriftFleck } from "@/components/NodeUI/CanvasTheme/types";

/** The outline harmonics a fleck sprite uses: 2 squashes, 3 dents, 4 makes a diamond. */
export const DRIFT_FLECK_HARMONICS = [2, 3, 4, 5];
/** Where a fleck's halo darkens most, past its edge, as a fraction of the radius. */
export const DRIFT_FLECK_HALO_AT = 0.16;

/**
 * How far from its centre a fleck can paint, CSS px: its long radius grown by
 * the most its outline can bulge, its soft edge and any halo, plus a pixel.
 * The sprite is sized by it and the renderer culls by it, so a fleck at the
 * viewport's edge is never cut off before it leaves.
 */
export function driftFleckReach(fleck: DriftFleck): number {
  const bulge = DRIFT_FLECK_HARMONICS.reduce(
    (sum, order) => sum + fleck.wobble / Math.sqrt(order - 1),
    0
  );
  return (
    Math.max(fleck.rx, fleck.ry) *
      (1 + bulge) *
      (1 +
        Math.max(0.06, fleck.softness) +
        (fleck.halo > 0 ? DRIFT_FLECK_HALO_AT * 2 : 0)) +
    1
  );
}
