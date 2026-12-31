import { decodeDepthValues } from "./decodeDepthValues";
import type { DepthConvention } from "./types";

/** Returns opaque RGBA scalar depth: 0 near, 255 far, approximately relative. */
export function decodeDepthPixels(
  pixels: Uint8ClampedArray,
  convention: DepthConvention
): Uint8Array {
  const values = decodeDepthValues(pixels, convention);
  const result = new Uint8Array(pixels.length);
  for (let index = 0; index < values.length; index++) {
    const value = Math.round((values[index] ?? 0) * 255);
    result[index * 4] = value;
    result[index * 4 + 1] = value;
    result[index * 4 + 2] = value;
    result[index * 4 + 3] = 255;
  }
  return result;
}
