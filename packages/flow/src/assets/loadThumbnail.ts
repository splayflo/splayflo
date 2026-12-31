import { THUMB_MAX_DIMENSION } from "./constants";
import { readThumb } from "./readThumb";
import { thumbnailBlob } from "./thumbnailBlob";
import { videoPosterBlob } from "./videoPosterBlob";
import { writeThumb } from "./writeThumb";

export type ThumbnailGenerator = (
  blob: Blob,
  kind: "image" | "video",
  maxDimension: number
) => Promise<Blob>;

const defaultGenerator: ThumbnailGenerator = (blob, kind, maxDimension) =>
  kind === "video"
    ? videoPosterBlob(blob, maxDimension)
    : thumbnailBlob(blob, maxDimension);

/**
 * Returns a cached preview, generating and storing one on a miss. Resolves to
 * undefined when generation fails - callers fall back to the full asset (image)
 * or a placeholder (video). Failures are never cached, so a transient decode
 * error does not poison the tile forever.
 */
export async function loadThumbnail(
  assetId: string,
  source: Blob,
  kind: "image" | "video",
  generate: ThumbnailGenerator = defaultGenerator
): Promise<Blob | undefined> {
  const cached = await readThumb(assetId);
  if (cached) {
    return cached;
  }
  try {
    const generated = await generate(source, kind, THUMB_MAX_DIMENSION);
    await writeThumb(assetId, generated);
    return generated;
  } catch {
    return undefined;
  }
}
