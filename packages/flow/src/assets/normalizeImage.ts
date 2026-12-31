import { computeScaledDims } from "./computeScaledDims";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_DIMENSION,
  NORMALIZED_IMAGE_MIME,
  NORMALIZED_IMAGE_QUALITY,
} from "./constants";
import { NotAnImageError } from "./NotAnImageError";

/**
 * Decodes an image blob and downscales/re-encodes it (webp) when it exceeds
 * MAX_IMAGE_DIMENSION or MAX_IMAGE_BYTES. Within-threshold files pass through
 * with their original bytes and mime. Rejects with NotAnImageError for
 * non-image or undecodable input.
 */
export async function normalizeImage(
  file: Blob
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith("image/")) {
    throw new NotAnImageError();
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new NotAnImageError();
  }

  try {
    const { width, height } = bitmap;
    const withinDims = Math.max(width, height) <= MAX_IMAGE_DIMENSION;
    if (withinDims && file.size <= MAX_IMAGE_BYTES) {
      return { blob: file, width, height };
    }

    const scaled = computeScaledDims(width, height, MAX_IMAGE_DIMENSION);
    const canvas = new OffscreenCanvas(scaled.width, scaled.height);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new NotAnImageError();
    }
    context.drawImage(bitmap, 0, 0, scaled.width, scaled.height);
    const blob = await canvas.convertToBlob({
      type: NORMALIZED_IMAGE_MIME,
      quality: NORMALIZED_IMAGE_QUALITY,
    });
    return { blob, width: scaled.width, height: scaled.height };
  } finally {
    bitmap.close();
  }
}
