import type {
  CompositionImageSource,
  CompositionLayerSettings,
} from "@/components/Compositor/types";
import { layerCachePixelRatio } from "./layerCachePixelRatio";
import { layerHeight } from "./layerHeight";

/**
 * Pixels of the canvas an adjusted layer is drawn into while it is edited: the
 * layer's own size, never more than the cropped source has, and smaller while
 * a slider is held.
 */
export function adjustedImageSize(
  layer: Pick<CompositionLayerSettings, "width" | "crop">,
  source: Pick<CompositionImageSource, "width" | "height">,
  previewing: boolean
): { width: number; height: number } {
  const ratio = layerCachePixelRatio(layer, source, previewing);
  return {
    width: Math.max(1, Math.round(layer.width * ratio)),
    height: Math.max(1, Math.round(layerHeight(layer, source) * ratio)),
  };
}
