import type {
  FrameObject,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { LayerMatrix } from "./layerMatrix";

/** The box around a drawn thing's visible pixels, in fractions of the frame: where the outline and handles go. */
export function objectFrameBox(
  { row, m }: { row: Pick<FrameObject, "visible">; m: LayerMatrix },
  output: ParallaxSize
): { left: number; top: number; right: number; bottom: number } {
  const { visible } = row;
  return {
    left: (m.e + m.a * visible.x) / output.width,
    right: (m.e + m.a * (visible.x + visible.width)) / output.width,
    top: (m.f + m.d * visible.y) / output.height,
    bottom: (m.f + m.d * (visible.y + visible.height)) / output.height,
  };
}
