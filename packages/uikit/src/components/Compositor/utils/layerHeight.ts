import type {
  CompositionImageSource,
  CompositionLayerSettings,
} from "@/components/Compositor/types";

export function layerHeight(
  layer: Pick<CompositionLayerSettings, "width" | "crop">,
  source: Pick<CompositionImageSource, "width" | "height"> | undefined
): number {
  if (!source) {
    return layer.width;
  }
  return (
    (layer.width * (source.height * layer.crop.height)) /
    (source.width * layer.crop.width)
  );
}
