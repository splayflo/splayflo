import { PUSH_MIN_M } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  SceneFrame,
  SceneMoment,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { referenceAt } from "./referenceAt";

const CENTER = { x: 0.5, y: 0.5 };
/** A push that stopped `PUSH_MIN_M` short of a layer leaves it a hair nearer or farther; it still counts. */
const ROUNDING_M = 1e-9;

/**
 * The depth a gesture push (Move or ⌥) goes by: that of the nearest scene
 * layer at least `PUSH_MIN_M` in front of camera `key`, so a push slows
 * toward the foreground and stops short of it instead of passing it. With no
 * such layer, the one at the frame's center at the moment (null when the
 * camera has passed every layer).
 */
export function pushReferenceAt(
  frame: SceneFrame,
  at: SceneMoment,
  key: CameraKey
): number | null {
  let nearest = Number.POSITIVE_INFINITY;
  for (const layer of frame.layers) {
    const depth = layer.distance - key.z;
    if (depth >= PUSH_MIN_M - ROUNDING_M && depth < nearest) {
      nearest = depth;
    }
  }
  return Number.isFinite(nearest)
    ? nearest
    : referenceAt(frame, at, CENTER, key);
}
