import { SLIDER_PREVIEW_PIXEL_RATIO } from "@/components/Compositor/constants";
import type {
  CompositionImageSource,
  CompositionLayerSettings,
} from "@/components/Compositor/types";

/** Cache pixels per frame pixel: the layer's own size, never more than the cropped source has. */
export function layerCachePixelRatio(
  layer: Pick<CompositionLayerSettings, "width" | "crop">,
  source: Pick<CompositionImageSource, "width">,
  previewing: boolean
): number {
  const ratio = Math.min(1, (source.width * layer.crop.width) / layer.width);
  return previewing ? ratio * SLIDER_PREVIEW_PIXEL_RATIO : ratio;
}
