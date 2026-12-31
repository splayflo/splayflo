import type { SkeletonPace } from "./Skeleton.types";

/** On-screen edge of one star tile, in CSS pixels. */
export const STAR_DRIFT_TILE_PX = 480;

/**
 * Sideways drift of the nearest star layer, in CSS pixels per second; farther
 * layers drift slower by their `depth`, as the canvas sky does when panned.
 */
export const SKELETON_STAR_DRIFT_PX_PER_S = {
  busy: 32,
  idle: 8,
  still: 0,
} satisfies Record<SkeletonPace, number>;
