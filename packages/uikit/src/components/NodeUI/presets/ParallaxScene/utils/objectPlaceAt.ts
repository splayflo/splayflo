import type { WorldPlace } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** A moving thing's place at eased progress `progress`: a straight line in the world. */
export function objectPlaceAt(
  start: WorldPlace,
  end: WorldPlace,
  progress: number
): WorldPlace {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
    z: start.z + (end.z - start.z) * progress,
  };
}
