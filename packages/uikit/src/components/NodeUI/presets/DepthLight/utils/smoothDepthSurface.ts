/**
 * Irons the fine texture out of a depth map while keeping its edges: each
 * value becomes a weighted mean of its neighbors within `radius` pixels, rows
 * first, then columns, and a neighbor counts less the further its depth is
 * from the center's, not at all past `tolerance`. Bumps smaller than the
 * tolerance flatten; an object standing in front of the fog keeps its outline.
 */
export function smoothDepthSurface(
  values: Float32Array,
  width: number,
  height: number,
  radius: number,
  tolerance: number
): Float32Array {
  if (values.length !== width * height) {
    throw new Error("Depth values do not match the given size.");
  }
  const reach = Math.round(radius);
  if (reach < 1 || tolerance <= 0) {
    return values.slice();
  }
  const transposed = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  smoothRows(values, transposed, width, height, reach, tolerance);
  smoothRows(transposed, result, height, width, reach, tolerance);
  return result;
}

/** Smooths each row and writes it transposed, so a second call does columns. */
function smoothRows(
  source: Float32Array,
  target: Float32Array,
  width: number,
  height: number,
  reach: number,
  tolerance: number
) {
  for (let row = 0; row < height; row++) {
    const offset = row * width;
    for (let column = 0; column < width; column++) {
      const center = source[offset + column] ?? 0;
      let sum = 0;
      let total = 0;
      const first = Math.max(0, column - reach);
      const last = Math.min(width - 1, column + reach);
      for (let other = first; other <= last; other++) {
        const value = source[offset + other] ?? 0;
        const difference = (value - center) / tolerance;
        if (difference * difference >= 1) {
          continue;
        }
        const weight =
          (reach + 1 - Math.abs(other - column)) *
          (1 - difference * difference);
        sum += weight * value;
        total += weight;
      }
      target[column * height + row] = sum / total;
    }
  }
}
