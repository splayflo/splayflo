import { FRAME_PRESETS } from "@/components/Compositor/constants";
import type {
  CompositionImageSource,
  CompositionLayerSettings,
  FramePresetId,
} from "@/components/Compositor/types";
import { layerHeight } from "./layerHeight";

export function fitLayer(
  layer: Pick<CompositionLayerSettings, "crop">,
  source: Pick<CompositionImageSource, "width" | "height"> | undefined,
  frame: FramePresetId,
  mode: "fit" | "fill"
): Pick<CompositionLayerSettings, "x" | "y" | "width" | "rotation"> {
  const size = FRAME_PRESETS[frame];
  const aspect = layerHeight({ width: 1, crop: layer.crop }, source);
  const widthForHeight = size.height / aspect;
  const width =
    mode === "fit"
      ? Math.min(size.width, widthForHeight)
      : Math.max(size.width, widthForHeight);
  return { x: size.width / 2, y: size.height / 2, width, rotation: 0 };
}
