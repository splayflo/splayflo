import { mulberry32 } from "./mulberry32";
import type {
  StarFieldLayerSpec,
  StarFieldParams,
  StarFieldStar,
} from "./types";

/** Edge inset ≥ the largest star radius across params × layer sizeScale. */
const STAR_EDGE_INSET = 2;

/**
 * One deterministic, repeatable tile of stars for a single parallax layer.
 *
 * Positions are tile-space; radii are screen pixels at zoom 1. The consumer
 * repeats the tile as an SVG `<pattern>`, which is what lets the field ride the
 * canvas viewport without re-rasterizing every star per frame.
 *
 * The spec's seed drives a fixed-order PRNG, so dark and light params yield
 * identical positions for the same layer, and different layers never overlap.
 */
export function starFieldStars(
  params: StarFieldParams,
  spec: StarFieldLayerSpec
): readonly StarFieldStar[] {
  const rnd = mulberry32(spec.seed);
  // Keep every star clear of the tile edge so repeats never clip one in half.
  // The inset is a constant, not per-params: deriving it from the mode's star
  // size would shift every position between dark and light.
  const span = spec.tileSize - 2 * STAR_EDGE_INSET;
  const stars: StarFieldStar[] = [];
  for (let i = 0; i < spec.count; i++) {
    const x = Number((STAR_EDGE_INSET + rnd() * span).toFixed(2));
    const y = Number((STAR_EDGE_INSET + rnd() * span).toFixed(2));
    const alpha = Number(
      Math.min(
        1,
        (params.alphaMin + rnd() * (params.alphaMax - params.alphaMin)) *
          spec.alphaScale
      ).toFixed(2)
    );
    const size = rnd() < 0.85 ? params.sizeSmall : params.sizeLarge;
    stars.push({
      x,
      y,
      radius: (size / 2) * spec.sizeScale,
      alpha,
      fill: `rgb(${params.r},${params.g},${params.b})`,
    });
  }
  return stars;
}
