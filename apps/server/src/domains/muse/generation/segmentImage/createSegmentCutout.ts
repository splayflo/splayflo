import { sniffImageMime } from "@/utils/sniffImageMime";
import { transformedPng } from "./checkSegmentSource";
import {
  encodeSegmentPng,
  normalizeSegmentRaster,
  SEGMENT_MAX_PIXELS,
} from "./segmentRaster";

/** Apply coverage to the admitted source without changing its framing or RGB. */
export async function createSegmentCutout(
  source: Uint8Array | Blob,
  nativeMask: Uint8Array
) {
  if (
    sniffImageMime(nativeMask) !== "image/png" ||
    transformedPng(nativeMask)
  ) {
    throw new Error("Mask must be an untransformed still PNG");
  }
  const foreground = await normalizeSegmentRaster(source);
  const matte = await normalizeSegmentRaster(nativeMask);
  const { width, height, stride, rows } = foreground;
  if (width !== matte.width || height !== matte.height) {
    throw new Error("Mask dimensions do not match the source");
  }
  for (let y = 0; y < height; y++) {
    for (let at = y * stride + 1; at < (y + 1) * stride; at += 4) {
      const coverage = matte.rows[at];
      if (
        matte.rows[at + 1] !== coverage ||
        matte.rows[at + 2] !== coverage ||
        matte.rows[at + 3] !== 255
      ) {
        throw new Error("Mask must contain opaque grayscale coverage");
      }
      rows[at + 3] = Math.round((rows[at + 3] * coverage) / 255);
    }
  }
  const bytes = await new Bun.Image(encodeSegmentPng(foreground), {
    autoOrient: false,
    maxPixels: SEGMENT_MAX_PIXELS,
  })
    .webp({ lossless: true })
    .bytes();
  return { bytes, width, height };
}
