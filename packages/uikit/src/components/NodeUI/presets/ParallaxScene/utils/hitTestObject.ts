import { OPAQUE_ALPHA } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ParallaxPoint,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawOrder } from "./drawOrder";

/**
 * The moving thing under a press, nearest the camera first, judged by its
 * opaque pixels: a scene layer covering it does not stop the grab, and a
 * thing the camera has passed is never hit. `point` is in fractions of the
 * picture. Returns the row's key, or null.
 */
export function hitTestObject(
  frame: SceneFrame,
  progress: number,
  point: ParallaxPoint
): string | null {
  const { output } = frame.view;
  const items = drawOrder(frame, progress);
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (item?.kind !== "object") {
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
      return row.key;
    }
  }
  return null;
}
