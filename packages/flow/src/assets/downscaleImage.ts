import { computeScaledDims } from "./computeScaledDims";
import { thumbnailBlob } from "./thumbnailBlob";

/**
 * The image unchanged when its long edge is within `maxDimension`; otherwise a
 * webp at that size (`thumbnailBlob`'s recipe).
 */
export async function downscaleImage(
  blob: Blob,
  maxDimension: number
): Promise<{ blob: Blob; width: number; height: number; scaled: boolean }> {
  const bitmap = await createImageBitmap(blob);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  const fitted = computeScaledDims(size.width, size.height, maxDimension);
  if (fitted.width === size.width && fitted.height === size.height) {
    return { blob, ...size, scaled: false };
  }
  return {
    blob: await thumbnailBlob(blob, maxDimension),
    ...fitted,
    scaled: true,
  };
}
