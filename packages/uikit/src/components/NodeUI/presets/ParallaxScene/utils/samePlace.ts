import type { WorldPlace } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Two places with every coordinate equal: writing one over the other changes nothing. */
export function samePlace(one: WorldPlace, other: WorldPlace): boolean {
  return one.x === other.x && one.y === other.y && one.z === other.z;
}
