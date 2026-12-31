export type ModelOutline = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/**
 * The smallest box holding every pixel with any alpha in RGBA pixels of a
 * `width`×`height` picture (inclusive edges), or null for a blank one.
 */
export function findModelOutline(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): ModelOutline | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return right < 0 ? null : { left, top, right, bottom };
}
