import { DISTANCE_RANGE } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { SceneMove } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clamp } from "./clamp";

/** Nearest and Farthest stay at least this ratio apart, so the depth map has a span to cover. */
const MIN_SPAN = 1.01;

/**
 * The move with Nearest or Farthest set, inside the distance range. The end
 * that moves stops short of the other one rather than pushing it.
 */
export function withDepthSpan(
  move: SceneMove,
  change: { nearest: number } | { farthest: number }
): SceneMove {
  if ("nearest" in change) {
    return {
      ...move,
      nearest: clamp(change.nearest, {
        min: DISTANCE_RANGE.min,
        max: move.farthest / MIN_SPAN,
      }),
    };
  }
  return {
    ...move,
    farthest: clamp(change.farthest, {
      min: move.nearest * MIN_SPAN,
      max: DISTANCE_RANGE.max,
    }),
  };
}
