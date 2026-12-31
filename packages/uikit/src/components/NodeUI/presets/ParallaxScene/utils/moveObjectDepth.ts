import {
  NEAR_M,
  POSITION_LIMIT,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameView,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { fromFrame } from "./fromFrame";
import { toFrame } from "./toFrame";

const limit = (value: number) =>
  Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, value));

/**
 * `NEAR_M` plus a hair: adding the depth to the camera's z and subtracting
 * it again can land a rounding error below `NEAR_M`, where the thing would
 * vanish.
 */
const NEAREST_DEPTH_M = NEAR_M * (1 + 1e-9);

/**
 * Moves a thing nearer or farther on the same spot of the picture (Mise's
 * `craftAtDistance`): its depth from the camera is multiplied by `factor`
 * (above 1 is farther) and its on-screen size divides by it. It never comes
 * nearer than `NEAR_M`, and a thing the camera cannot see is not moved. The
 * position stops at `POSITION_LIMIT`.
 */
export function moveObjectDepth(
  place: WorldPlace,
  key: CameraKey,
  factor: number,
  view: FrameView
): WorldPlace {
  const seen = toFrame(place, key, view);
  if (!(seen && factor > 0 && Number.isFinite(factor))) {
    return { ...place };
  }
  const depth = Math.max(NEAREST_DEPTH_M, seen.depth * factor);
  const moved = fromFrame(seen, depth, key, view);
  if (
    !(
      Number.isFinite(moved.x) &&
      Number.isFinite(moved.y) &&
      Number.isFinite(moved.z)
    )
  ) {
    return { ...place };
  }
  return { x: limit(moved.x), y: limit(moved.y), z: limit(moved.z) };
}
