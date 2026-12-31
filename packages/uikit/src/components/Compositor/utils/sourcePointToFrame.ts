import type {
  CompositionImageSource,
  CompositionLayerSettings,
  CompositionPoint,
} from "@/components/Compositor/types";
import { rotatePoint } from "./rotatePoint";

/** Where a source pixel appears in the frame: the same transform Konva applies to the layer's node. */
export function sourcePointToFrame(
  layer: CompositionLayerSettings,
  source: Pick<CompositionImageSource, "width" | "height">,
  point: CompositionPoint
): CompositionPoint {
  const scale = layer.width / (source.width * layer.crop.width);
  const centreX = source.width * (layer.crop.x + layer.crop.width / 2);
  const centreY = source.height * (layer.crop.y + layer.crop.height / 2);
  const local = {
    x: (point.x - centreX) * scale * (layer.flipX ? -1 : 1),
    y: (point.y - centreY) * scale * (layer.flipY ? -1 : 1),
  };
  const turned = rotatePoint(local, layer.rotation);
  return { x: layer.x + turned.x, y: layer.y + turned.y };
}
