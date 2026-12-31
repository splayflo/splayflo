import { normalizeImage } from "@/assets/normalizeImage";
import type { MediaRef } from "@/assets/types";
import { MAX_IMPORTED_MEDIA_BYTES } from "@/media/constants";
import { decodeMedia } from "@/media/decodeMedia";
import { getImportedMediaMime } from "@/media/getImportedMediaMime";
import { kindFromMime } from "@/media/kindFromMime";
import type { DecodedMedia } from "@/media/validateDecodedMedia";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";

type StoreMediaFileDependencies = {
  decode?: (blob: Blob, kind: "audio" | "video") => Promise<DecodedMedia>;
  normalize?: typeof normalizeImage;
  /** The storage's `media.put`: stores the blob and returns its hash. */
  put: FlowStorage["media"]["put"];
};

export async function storeMediaFile({
  file,
  decode = decodeMedia,
  normalize = normalizeImage,
  put,
}: StoreMediaFileDependencies & { file: File }): Promise<{
  blob: Blob;
  media: MediaRef;
}> {
  const mime = getImportedMediaMime(file);
  const kind = kindFromMime(mime);
  if (!kind || kind === "model") {
    throw new Error("Unsupported file type");
  }
  if (file.size > MAX_IMPORTED_MEDIA_BYTES) {
    throw new Error("File is too large");
  }

  let assetBlob: Blob = file;
  let decoded: DecodedMedia;
  if (kind === "image") {
    const normalized = await normalize(file);
    assetBlob = normalized.blob;
    decoded = { width: normalized.width, height: normalized.height };
  } else {
    if (kind === "audio" && mime !== file.type) {
      assetBlob = file.slice(0, file.size, mime);
    }
    decoded = await decode(assetBlob, kind);
  }

  // Checked before anything is stored, so a file whose metadata cannot be
  // read leaves no blob behind. The asset id is the hash `put` returns.
  const candidate = buildMediaRef({
    assetId: "pending",
    blob: assetBlob,
    kind,
    decoded,
    name: file.name || `pasted-${kind}`,
  });
  if (!candidate) {
    throw new Error("Could not read media metadata");
  }

  const assetId = await put(assetBlob);
  return { blob: assetBlob, media: { ...candidate, assetId } };
}
