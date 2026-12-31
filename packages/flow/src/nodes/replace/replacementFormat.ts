import { normalizeMimeType } from "@/media/normalizeMimeType";

/** Metadata normalization only; source selection must first inspect the stored bytes. */
export function replacementFormat(mime: string): "png" | "jpeg" | "webp" {
  switch (normalizeMimeType(mime)) {
    case "image/png":
      return "png";
    case "image/jpeg":
    case "image/jpg":
      return "jpeg";
    case "image/webp":
      return "webp";
    default:
      throw new Error("Replace requires a PNG, JPEG, or WebP source image.");
  }
}
