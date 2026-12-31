import { SENSOR_LONG_SIDE_MM } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameView,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { baseFrame } from "./baseFrame";

/**
 * The frame's geometry: the painting lens as a focal length in painting
 * pixels (so the world is pinned to the painting, not to the output's shape)
 * and the base frame the output's shape cuts from the painting.
 */
export function frameView(
  painting: ParallaxSize,
  output: ParallaxSize,
  paintingLens: number
): FrameView {
  return {
    painting,
    output,
    base: baseFrame(painting, output),
    focal:
      (Math.max(painting.width, painting.height) * paintingLens) /
      SENSOR_LONG_SIDE_MM,
  };
}
