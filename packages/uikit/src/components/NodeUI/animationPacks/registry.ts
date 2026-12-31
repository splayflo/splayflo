import { pulsePack } from "./packs/pulse";
import { shimmerPack } from "./packs/shimmer";
import type { AnimationPack } from "./types";

export const DEFAULT_PACK_ID = "shimmer";

export const ANIMATION_PACKS: Record<string, AnimationPack> = {
  [shimmerPack.id]: shimmerPack,
  [pulsePack.id]: pulsePack,
};

export function getPack(id: string): AnimationPack {
  return ANIMATION_PACKS[id] ?? ANIMATION_PACKS[DEFAULT_PACK_ID];
}
