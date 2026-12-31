import type {
  CompositionImageSource,
  CompositionLayerSettings,
  CropRect,
} from "@/components/Compositor/types";
import { layerHeight } from "./layerHeight";

export type LayerNodeConfig = {
  x: number;
  y: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  visible: boolean;
  /** Source pixels; undefined while there is no source. */
  crop: CropRect | undefined;
};

export function layerNodeConfig(
  layer: CompositionLayerSettings,
  source: Pick<CompositionImageSource, "width" | "height"> | undefined
): LayerNodeConfig {
  const height = layerHeight(layer, source);
  return {
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height,
    offsetX: layer.width / 2,
    offsetY: height / 2,
    rotation: layer.rotation,
    scaleX: layer.flipX ? -1 : 1,
    scaleY: layer.flipY ? -1 : 1,
    opacity: layer.opacity,
    visible: !layer.hidden,
    crop: source
      ? {
          x: layer.crop.x * source.width,
          y: layer.crop.y * source.height,
          width: layer.crop.width * source.width,
          height: layer.crop.height * source.height,
        }
      : undefined,
  };
}
