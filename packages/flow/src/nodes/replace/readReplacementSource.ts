import { sniffImageMime } from "@splayflo/models/contracts/media/sniffImageMime";
import type { FlowStorage } from "@/storage/types";
import type { ReplaceImage } from "./types";

/** The content-addressed original is authoritative, even if saved MIME/name/size is stale. */
export async function readReplacementSource(
  source: ReplaceImage,
  media: FlowStorage["media"] | Blob
): Promise<{ source: ReplaceImage; blob: Blob }> {
  const stored = "get" in media ? await media.get(source.assetId) : media;
  if (!stored) {
    throw new Error("The source image is no longer stored.");
  }
  const mime = sniffImageMime(
    new Uint8Array(await stored.slice(0, 12).arrayBuffer())
  );
  if (!mime) {
    throw new Error(
      "Replace requires a PNG, JPEG, or WebP source image. The stored source bytes are unsupported."
    );
  }
  return {
    source: { ...source, mime, size: stored.size },
    blob: stored.type === mime ? stored : new Blob([stored], { type: mime }),
  };
}
