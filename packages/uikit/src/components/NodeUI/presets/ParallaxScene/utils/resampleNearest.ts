import type { ParallaxSize } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** Resizes a one-value-per-pixel map by taking the nearest source pixel. */
export function resampleNearest(
  values: ArrayLike<number>,
  size: ParallaxSize,
  target: ParallaxSize
): Uint8Array {
  const out = new Uint8Array(target.width * target.height);
  for (let y = 0; y < target.height; y++) {
    const sourceY = Math.min(
      size.height - 1,
      Math.floor(((y + 0.5) * size.height) / target.height)
    );
    for (let x = 0; x < target.width; x++) {
      const sourceX = Math.min(
        size.width - 1,
        Math.floor(((x + 0.5) * size.width) / target.width)
      );
      out[y * target.width + x] = values[sourceY * size.width + sourceX] ?? 0;
    }
  }
  return out;
}
