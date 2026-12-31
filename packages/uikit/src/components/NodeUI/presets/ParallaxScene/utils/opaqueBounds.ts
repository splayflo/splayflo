import { OPAQUE_ALPHA } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { PixelBox } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The box around a layer's opaque pixels, or null when it has none. */
export function opaqueBounds(
  alpha: ArrayLike<number>,
  width: number,
  height: number
): PixelBox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((alpha[y * width + x] ?? 0) >= OPAQUE_ALPHA) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return maxX < 0
    ? null
    : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
