import { useContext } from "react";
import { AnimationPackContext } from "./AnimationPackProvider";
import { DEFAULT_PACK_ID, getPack } from "./registry";
import type { AnimationPack } from "./types";

export function useAnimationPack(): AnimationPack {
  return useContext(AnimationPackContext) ?? getPack(DEFAULT_PACK_ID);
}
