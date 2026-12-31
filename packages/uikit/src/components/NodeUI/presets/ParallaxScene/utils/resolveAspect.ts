import {
  PARALLAX_ASPECTS,
  PARALLAX_OUTPUT_SIZES,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ParallaxAspect,
  ParallaxSize,
  SceneAspect,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** A chosen shape, or for "auto" the preset nearest the painting's shape. */
export function resolveAspect(
  aspect: SceneAspect,
  painting: ParallaxSize | null
): ParallaxAspect {
  if (aspect !== "auto") {
    return aspect;
  }
  if (painting === null) {
    return "9:16";
  }
  const ratio = painting.width / painting.height;
  let best: ParallaxAspect = "9:16";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const preset of PARALLAX_ASPECTS) {
    const size = PARALLAX_OUTPUT_SIZES[preset]["720p"];
    const distance = Math.abs(Math.log(ratio / (size.width / size.height)));
    if (distance < bestDistance) {
      best = preset;
      bestDistance = distance;
    }
  }
  return best;
}
