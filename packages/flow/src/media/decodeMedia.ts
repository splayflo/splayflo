import type { MediaKind } from "@/assets/types";
import { decodeImage } from "./decodeImage";
import { decodeTimed } from "./decodeTimed";
import type { DecodedMedia } from "./validateDecodedMedia";

export function decodeMedia(
  blob: Blob,
  kind: MediaKind
): Promise<DecodedMedia> {
  if (kind === "model") {
    // A model file is stored by its bytes and read only by the 3D stage.
    return Promise.resolve({});
  }
  if (kind === "image") {
    return decodeImage(blob);
  }
  return decodeTimed(blob, kind);
}
