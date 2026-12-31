import type { ParallaxSize } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The size scaled down so its long side is at most `longSide`, in whole pixels, never below 1. */
export function fitLongSide(
  size: ParallaxSize,
  longSide: number
): ParallaxSize {
  const scale = Math.min(1, longSide / Math.max(size.width, size.height));
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}
