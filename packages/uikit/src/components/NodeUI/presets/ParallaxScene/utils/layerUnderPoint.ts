import { OPAQUE_ALPHA } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameLayer,
  ParallaxPoint,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawOrder } from "./drawOrder";

/**
 * The scene layer a press points at: the nearest one that is opaque there,
 * else the farthest one the camera still sees (so a press on a gap acts on
 * the layer behind it). `point` is in fractions of the picture. Null when
 * the camera has passed every layer.
 */
export function layerUnderPoint(
  frame: SceneFrame,
  progress: number,
  point: ParallaxPoint
): FrameLayer | null {
  const { output } = frame.view;
  const layers = drawOrder(frame, progress).flatMap((item) =>
    item.kind === "layer" ? [item] : []
  );
  for (let index = layers.length - 1; index >= 0; index--) {
    const item = layers[index];
    if (!item) {
      continue;
    }
    const { row, m } = item;
    const x = (point.x * output.width - m.e) / m.a;
    const y = (point.y * output.height - m.f) / m.d;
    if (x < 0 || y < 0 || x >= row.image.width || y >= row.image.height) {
      continue;
    }
    const alphaX = Math.floor((x * row.alphaSize.width) / row.image.width);
    const alphaY = Math.floor((y * row.alphaSize.height) / row.image.height);
    if (
      (row.alpha[alphaY * row.alphaSize.width + alphaX] ?? 0) >= OPAQUE_ALPHA
    ) {
      return row;
    }
  }
  return layers[0]?.row ?? null;
}
