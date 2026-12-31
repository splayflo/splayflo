import { DEPTH_FILL_DIRECTIONS, DEPTH_QUALITY } from "./constants";

/** Extend visible farther surfaces into the band a moving foreground can reveal.
 * RGB is reconstructed background color; alpha stores its depth, not opacity.
 * Original pixels are never modified. This cannot recover unseen semantic detail.
 */
export function prepareDepthLayers(
  color: Uint8ClampedArray,
  depth: Float32Array,
  width: number,
  height: number,
  displacement: number,
  donorMask?: Uint8Array
): Uint8Array {
  if (
    width < 1 ||
    height < 1 ||
    depth.length !== width * height ||
    color.length !== depth.length * 4 ||
    (donorMask !== undefined && donorMask.length !== depth.length)
  ) {
    throw new Error("Background layer dimensions do not match");
  }
  const result = new Uint8Array(color);
  const scores = new Float32Array(depth.length);
  const donors = new Int32Array(depth.length);
  const farthest = new Float32Array(depth);
  const weights = new Float32Array(depth.length);
  const sums = new Float32Array(color.length);
  for (const [dx, dy] of DEPTH_FILL_DIRECTIONS) {
    const decay =
      Math.hypot(dx / width, dy / height) /
      Math.max(displacement, Number.EPSILON);
    for (let row = 0; row < height; row++) {
      const y = dy < 0 ? height - row - 1 : row;
      for (let col = 0; col < width; col++) {
        const x = dx < 0 ? width - col - 1 : col;
        const index = y * width + x;
        const here = depth[index] ?? 0;
        scores[index] =
          donorMask && !donorMask[index] ? Number.NEGATIVE_INFINITY : here;
        donors[index] = donorMask && !donorMask[index] ? -1 : index;
        const px = x - dx;
        const py = y - dy;
        if (px < 0 || px >= width || py < 0 || py >= height) {
          continue;
        }
        const previous = py * width + px;
        const score = (scores[previous] ?? 0) - decay;
        if (score <= (scores[index] ?? here)) {
          continue;
        }
        const donor = donors[previous] ?? index;
        if (donor < 0) {
          continue;
        }
        scores[index] = score;
        donors[index] = donor;
        if (score <= here) {
          continue;
        }
        const far = depth[donor] ?? here;
        if (far - here < DEPTH_QUALITY.edgeJump) {
          continue;
        }
        const oldFar = farthest[index] ?? here;
        if (far < oldFar - DEPTH_QUALITY.edgeJump) {
          continue;
        }
        if (far > oldFar + DEPTH_QUALITY.edgeJump) {
          weights[index] = 0;
          sums.fill(0, index * 4, index * 4 + 4);
        }
        farthest[index] = Math.max(oldFar, far);
        const weight = score - here;
        weights[index] = (weights[index] ?? 0) + weight;
        for (let channel = 0; channel < 4; channel++) {
          const value =
            channel === 3 ? far * 255 : (color[donor * 4 + channel] ?? 0);
          const target = index * 4 + channel;
          sums[target] = (sums[target] ?? 0) + value * weight;
        }
      }
    }
  }
  for (let index = 0; index < depth.length; index++) {
    const weight = weights[index] ?? 0;
    result[index * 4 + 3] = Math.round((depth[index] ?? 0) * 255);
    if (weight > 0) {
      for (let channel = 0; channel < 4; channel++) {
        result[index * 4 + channel] = Math.round(
          (sums[index * 4 + channel] ?? 0) / weight
        );
      }
    }
  }
  return result;
}
