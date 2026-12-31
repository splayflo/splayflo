import { DEPTH_QUALITY } from "./constants";

/** A stable image-wide budget, based on the length and size of depth discontinuities. */
export function depthDisplacementLimit(
  depth: Float32Array,
  width: number,
  height: number,
  requested: number
): number {
  let edges = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const value = depth[index] ?? 0;
      const across = x > 0 ? Math.abs(value - (depth[index - 1] ?? value)) : 0;
      const down =
        y > 0 ? Math.abs(value - (depth[index - width] ?? value)) : 0;
      if (across >= DEPTH_QUALITY.edgeJump) {
        edges += across;
      }
      if (down >= DEPTH_QUALITY.edgeJump) {
        edges += down;
      }
    }
  }
  const burden = edges / Math.sqrt(width * height);
  return Math.min(
    requested,
    Math.max(
      DEPTH_QUALITY.minimumDisplacement,
      requested / (1 + burden * DEPTH_QUALITY.edgeWeight)
    )
  );
}
