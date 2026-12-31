import { SPECTRAL_STOPS } from "./constants";
import type { DepthConvention } from "./types";

/** Returns one relative depth per pixel, 0 near to 1 far, at full precision. */
export function decodeDepthValues(
  pixels: Uint8ClampedArray,
  convention: DepthConvention
): Float32Array {
  if (pixels.length === 0 || pixels.length % 4 !== 0) {
    throw new Error("Depth must contain complete RGBA pixels.");
  }
  const result = new Float32Array(pixels.length / 4);
  let distanceTotal = 0;
  let outliers = 0;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const r = pixels[offset] ?? 0;
    const g = pixels[offset + 1] ?? 0;
    const b = pixels[offset + 2] ?? 0;
    if (pixels[offset + 3] !== 255) {
      throw new Error("Depth must be opaque.");
    }
    let depth = r / 255;
    if (convention === "marigold-spectral") {
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let segment = 0; segment < SPECTRAL_STOPS.length - 1; segment++) {
        const a = SPECTRAL_STOPS[segment];
        const z = SPECTRAL_STOPS[segment + 1];
        if (!(a && z)) {
          continue;
        }
        const dr = z[0] - a[0];
        const dg = z[1] - a[1];
        const db = z[2] - a[2];
        const t = Math.min(
          1,
          Math.max(
            0,
            ((r - a[0]) * dr + (g - a[1]) * dg + (b - a[2]) * db) /
              (dr * dr + dg * dg + db * db)
          )
        );
        const distance =
          (r - a[0] - t * dr) ** 2 +
          (g - a[1] - t * dg) ** 2 +
          (b - a[2] - t * db) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          depth = (segment + t) / (SPECTRAL_STOPS.length - 1);
        }
      }
      distanceTotal += Math.sqrt(bestDistance);
      if (bestDistance > 45 ** 2) {
        outliers++;
      }
    } else {
      if (Math.max(r, g, b) - Math.min(r, g, b) > 4) {
        throw new Error("This convention requires a grayscale depth map.");
      }
      if (convention === "grayscale-near-white") {
        depth = 1 - depth;
      }
    }
    result[offset / 4] = depth;
  }
  // Our tolerances allow mild compression/resampling noise, not another palette.
  if (distanceTotal / result.length > 22 || outliers / result.length > 0.15) {
    throw new Error("Depth colors do not match the Marigold Spectral palette.");
  }
  return result;
}
