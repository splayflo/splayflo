import { BAYER_8X8 } from "@/components/NodeUI/presets/ParallaxScene/constants";

/**
 * Adds an 8×8 Bayer threshold to each colour channel, in place, so a palette
 * lookup turns banding into a fine fixed pattern. The pattern belongs to the
 * screen, not the image, so it does not crawl when the layers move. Alpha is
 * left alone; the clamped array keeps every value within 0–255.
 */
export function orderedDither(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  amplitude: number
): void {
  if (amplitude === 0) {
    return;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const level = BAYER_8X8[(y % 8) * 8 + (x % 8)] ?? 0;
      const offset = ((level + 0.5) / 64 - 0.5) * amplitude;
      const index = (y * width + x) * 4;
      rgba[index] = (rgba[index] ?? 0) + offset;
      rgba[index + 1] = (rgba[index + 1] ?? 0) + offset;
      rgba[index + 2] = (rgba[index + 2] ?? 0) + offset;
    }
  }
}
