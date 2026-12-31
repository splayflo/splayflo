import {
  DEFAULT_LAYER_SETTINGS,
  DISTANCE_RANGE,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { SceneLayerSettings } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * One scene layer's wire from anything. A distance is held to its range;
 * anything else, an old role row included, is the default: the distance comes
 * from the depth map or the order.
 */
export function readLayerSettings(value: unknown): SceneLayerSettings {
  const source = isRecord(value) ? value : {};
  const { distance } = source;
  if (typeof distance !== "number" || !Number.isFinite(distance)) {
    return DEFAULT_LAYER_SETTINGS;
  }
  return {
    version: 1,
    distance: Math.min(
      DISTANCE_RANGE.max,
      Math.max(DISTANCE_RANGE.min, distance)
    ),
  };
}
