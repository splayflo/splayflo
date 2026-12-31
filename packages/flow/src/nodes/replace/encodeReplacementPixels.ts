import createEncoder, {
  type WebPModule,
} from "@jsquash/webp/codec/enc/webp_enc.js";
import { defaultOptions } from "@jsquash/webp/meta.js";

/** Static baseline encoder keeps this worker self-contained, without SIMD detection or decoder code. */
export async function encodeReplacementPixels(
  pixels: ImageData
): Promise<ArrayBuffer> {
  const encoder: WebPModule = await createEncoder({ noInitialRun: true });
  const bytes = encoder.encode(pixels.data, pixels.width, pixels.height, {
    ...defaultOptions,
    lossless: 1,
    exact: 1,
    near_lossless: 100,
    alpha_quality: 100,
  });
  if (!bytes) {
    throw new Error("Could not encode the marked source.");
  }
  return bytes.slice().buffer;
}
