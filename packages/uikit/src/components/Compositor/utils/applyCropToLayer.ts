import type {
  CompositionImageSource,
  CompositionLayerSettings,
  CropRect,
} from "@/components/Compositor/types";
import { sourcePointToFrame } from "./sourcePointToFrame";

/** The patch that applies `crop` while every remaining pixel stays where it was on screen. */
export function applyCropToLayer(
  layer: CompositionLayerSettings,
  source: Pick<CompositionImageSource, "width" | "height">,
  crop: CropRect
): Pick<CompositionLayerSettings, "crop" | "width" | "x" | "y"> {
  const scale = layer.width / (source.width * layer.crop.width);
  const centre = sourcePointToFrame(layer, source, {
    x: source.width * (crop.x + crop.width / 2),
    y: source.height * (crop.y + crop.height / 2),
  });
  return {
    crop: { ...crop },
    width: scale * source.width * crop.width,
    x: centre.x,
    y: centre.y,
  };
}
