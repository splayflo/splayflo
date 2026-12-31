import { computeScaledDims } from "./computeScaledDims";
import { NORMALIZED_IMAGE_MIME, NORMALIZED_IMAGE_QUALITY } from "./constants";
import { NotAnImageError } from "./NotAnImageError";

/** Downscales an image blob to `maxDimension` and re-encodes it as webp. */
export async function thumbnailBlob(
  blob: Blob,
  maxDimension: number
): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scaled = computeScaledDims(bitmap.width, bitmap.height, maxDimension);
    const canvas = new OffscreenCanvas(scaled.width, scaled.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new NotAnImageError();
    }
    context.drawImage(bitmap, 0, 0, scaled.width, scaled.height);
    return await canvas.convertToBlob({
      type: NORMALIZED_IMAGE_MIME,
      quality: NORMALIZED_IMAGE_QUALITY,
    });
  } finally {
    bitmap.close();
  }
}
