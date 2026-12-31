import { STAR_LAYERS } from "./constants";
import { starFieldStars } from "./starFieldStars";
import type { StarFieldLayer, StarFieldParams } from "./types";

/** The full parallax stack for a mode, far layer first. */
export function starFieldLayers(
  params: StarFieldParams
): readonly StarFieldLayer[] {
  return STAR_LAYERS.map((spec) => ({
    depth: spec.depth,
    tileSize: spec.tileSize,
    stars: starFieldStars(params, spec),
  }));
}
