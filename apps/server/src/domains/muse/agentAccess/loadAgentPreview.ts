import type { MediaStore } from "@/domains/muse/media/types";
import { sniffImageMime } from "@/utils/sniffImageMime";

export const MAX_AGENT_PREVIEW_SOURCE_BYTES = 16 * 1024 * 1024;
export const MAX_AGENT_PREVIEW_PIXELS = 16 * 1024 * 1024;
export const MAX_AGENT_PREVIEW_EDGE = 1024;
export const MAX_AGENT_PREVIEW_BYTES = 5 * 1024 * 1024;

const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** Validates dimensions before pixel decoding and produces a bounded, metadata-free preview. */
export async function loadAgentPreview(
  media: Pick<MediaStore, "open">,
  assetId: string
) {
  const file = await media.open(assetId);
  if (
    file === undefined ||
    file.byteLength > MAX_AGENT_PREVIEW_SOURCE_BYTES ||
    !TYPES.has(file.mediaType)
  ) {
    return null;
  }
  try {
    const stored = Bun.file(file.path);
    if (stored.size !== file.byteLength) {
      return null;
    }
    const bytes = await stored.bytes();
    if (
      bytes.length !== file.byteLength ||
      sniffImageMime(bytes) !== file.mediaType ||
      new Bun.CryptoHasher("sha256").update(bytes).digest("hex") !== assetId
    ) {
      return null;
    }
    const picture = new Bun.Image(bytes, { autoOrient: false });
    const { width, height, format } = await picture.metadata();
    if (
      `image/${format}` !== file.mediaType ||
      !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) ||
      width <= 0 ||
      height <= 0 ||
      width * height > MAX_AGENT_PREVIEW_PIXELS
    ) {
      return null;
    }
    const scale = Math.min(1, MAX_AGENT_PREVIEW_EDGE / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const result = await picture
      .resize(targetWidth, targetHeight)
      .png()
      .toBuffer();
    if (result.byteLength > MAX_AGENT_PREVIEW_BYTES) {
      return null;
    }
    return {
      mimeType: "image/png",
      data: result.toString("base64"),
      width: targetWidth,
      height: targetHeight,
    };
  } catch {
    return null;
  }
}
