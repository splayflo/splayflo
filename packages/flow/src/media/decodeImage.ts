import type { DecodedMedia } from "./validateDecodedMedia";

export async function decodeImage(blob: Blob): Promise<DecodedMedia> {
  const bitmap = await createImageBitmap(blob);
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}
