import { blobToDataUrl } from "./blobToDataUrl";
import { NAME_IMAGE_MAX_DIMENSION } from "./constants";
import { thumbnailBlob } from "./thumbnailBlob";

/**
 * Encodes an image for the naming model at NAME_IMAGE_MAX_DIMENSION rather than
 * full size - a name only needs to read the subject, and base64 inflates the
 * request body by a third. Undecodable input falls back to the original bytes.
 */
export async function nameImageDataUrl(blob: Blob): Promise<string> {
  try {
    const shrunk = await thumbnailBlob(blob, NAME_IMAGE_MAX_DIMENSION);
    return await blobToDataUrl(shrunk);
  } catch {
    return await blobToDataUrl(blob);
  }
}
