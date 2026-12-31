import type { CameraKey } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Two keyframes with every field equal: writing one over the other changes nothing. */
export function sameKey(one: CameraKey, other: CameraKey): boolean {
  return (
    one.x === other.x &&
    one.y === other.y &&
    one.z === other.z &&
    one.aimX === other.aimX &&
    one.aimY === other.aimY &&
    one.zoom === other.zoom
  );
}
