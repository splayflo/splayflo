import { SIZE_ROUNDING_PX } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  LayerKind,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * A layer of the stack's shape is aligned: the same framing at any
 * resolution, within fal's rounding to multiples of 16. Anything else is a
 * sprite. The rounding is measured on the larger image of each pair, so a
 * small sprite never passes as a whole frame by being too small to tell.
 */
export function layerKind(layer: ParallaxSize, stack: ParallaxSize): LayerKind {
  if (
    [layer.width, layer.height, stack.width, stack.height].some(
      (value) => !Number.isFinite(value) || value <= 0
    )
  ) {
    return "sprite";
  }
  const difference = Math.abs(
    layer.width / layer.height / (stack.width / stack.height) - 1
  );
  const rounding =
    SIZE_ROUNDING_PX / Math.max(layer.width, stack.width) +
    SIZE_ROUNDING_PX / Math.max(layer.height, stack.height);
  return difference <= rounding ? "aligned" : "sprite";
}
