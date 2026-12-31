import { type DriftFleck, driftFleckReach } from "@splayflo/uikit";

/** One fleck to draw: its index in the plane and its centre on screen, CSS px. */
export type DriftPlacement = { index: number; x: number; y: number };

/**
 * Every copy of every fleck of one plane that touches a `width × height`
 * viewport, for a plane drawn at `scale` and shifted by `(offsetX, offsetY)`.
 *
 * The plane repeats every `period` px, so a fleck near an edge is drawn on
 * both sides of the seam, and a plane scaled smaller than the viewport is
 * drawn more than once across it.
 */
export function driftFleckPlacements(
  flecks: readonly DriftFleck[],
  {
    period,
    scale,
    offsetX,
    offsetY,
    width,
    height,
  }: {
    period: number;
    scale: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  }
): DriftPlacement[] {
  const span = period * scale;
  const placements: DriftPlacement[] = [];
  for (let index = 0; index < flecks.length; index++) {
    const fleck = flecks[index];
    if (!fleck) {
      continue;
    }
    const reach = driftFleckReach(fleck) * scale;
    const x0 = wrap(fleck.x * scale + offsetX, span);
    const y0 = wrap(fleck.y * scale + offsetY, span);
    for (let x = x0 - span; x - reach < width; x += span) {
      if (x + reach <= 0) {
        continue;
      }
      for (let y = y0 - span; y - reach < height; y += span) {
        if (y + reach > 0) {
          placements.push({ index, x, y });
        }
      }
    }
  }
  return placements;
}

function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}
