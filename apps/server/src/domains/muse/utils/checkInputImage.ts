import { Blob as BunBlob } from "node:buffer";
import { imageInputSizeError } from "@splayflo/models/contracts/imageInputSizeError";
import { sniffImageMime } from "@/utils/sniffImageMime";
import {
  ALLOWED_INPUT_IMAGE_MIMES,
  IMAGE_SNIFF_BYTES,
  MAX_INPUT_IMAGE_BYTES,
} from "../constants";

export type InputImageRejection = {
  reason: "unsupported_media_type" | "payload_too_large";
  error: string;
};

export type InputImageCheck =
  | { ok: true; mime: string }
  | ({ ok: false } & InputImageRejection);

/**
 * Whether an uploaded input image can be used, and its format as its bytes
 * name it. The upload's own type is never read: see `sniffImageMime`.
 */
export async function checkInputImage(image: Blob): Promise<InputImageCheck> {
  const bytes = new Uint8Array(
    await (image instanceof BunBlob
      ? image.slice(0, IMAGE_SNIFF_BYTES)
      : image
    ).arrayBuffer()
  );
  const mime = sniffImageMime(bytes.subarray(0, IMAGE_SNIFF_BYTES));
  if (mime === undefined || !ALLOWED_INPUT_IMAGE_MIMES.includes(mime)) {
    return {
      ok: false,
      reason: "unsupported_media_type",
      error: "Input image is not a PNG, JPEG or WebP file",
    };
  }
  if (image.size > MAX_INPUT_IMAGE_BYTES) {
    return {
      ok: false,
      reason: "payload_too_large",
      error: imageInputSizeError(
        image.size,
        MAX_INPUT_IMAGE_BYTES,
        "application"
      ),
    };
  }
  return { ok: true, mime };
}
