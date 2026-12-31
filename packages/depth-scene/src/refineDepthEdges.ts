import { DEPTH_QUALITY } from "./constants";

/** Move rough depth edges toward matching colors without averaging two surfaces. */
export function refineDepthEdges(
  color: Uint8ClampedArray,
  depth: Float32Array,
  width: number,
  height: number
): Float32Array {
  const result = new Float32Array(depth);
  const radius = DEPTH_QUALITY.edgeRefineRadius;
  const colorVariance = DEPTH_QUALITY.edgeColorSigma ** 2;
  const neighbors: { depth: number; weight: number }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const here = depth[index] ?? 0;
      const adjacent = [
        depth[y * width + Math.max(0, x - 1)],
        depth[y * width + Math.min(width - 1, x + 1)],
        depth[Math.max(0, y - 1) * width + x],
        depth[Math.min(height - 1, y + 1) * width + x],
      ];
      if (
        !adjacent.some(
          (value) => Math.abs((value ?? here) - here) >= DEPTH_QUALITY.edgeJump
        )
      ) {
        continue;
      }
      neighbors.length = 0;
      let total = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
            continue;
          }
          const neighbor = ny * width + nx;
          let difference = 0;
          for (let channel = 0; channel < 3; channel++) {
            difference +=
              ((color[index * 4 + channel] ?? 0) -
                (color[neighbor * 4 + channel] ?? 0)) **
              2;
          }
          const weight =
            1 /
            ((1 + difference / colorVariance) ** 2 *
              (1 + (dx * dx + dy * dy) / (radius * radius)));
          neighbors.push({ depth: depth[neighbor] ?? here, weight });
          total += weight;
        }
      }
      neighbors.sort((a, b) => a.depth - b.depth);
      let accumulated = 0;
      for (const neighbor of neighbors) {
        accumulated += neighbor.weight;
        if (accumulated >= total / 2) {
          result[index] = neighbor.depth;
          break;
        }
      }
    }
  }
  return result;
}
