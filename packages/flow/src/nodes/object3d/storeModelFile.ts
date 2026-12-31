import { MAX_IMPORTED_MEDIA_BYTES } from "@/media/constants";
import { MODEL_SNIFF_BYTES, sniffModelMime } from "@/media/sniffModelMime";
import type { ModelRef } from "@/nodes/modelView/types";
import type { FlowStorage } from "@/storage/types";
import { OBJECT3D_MESSAGES } from "./constants";

/**
 * Stores a GLB or binary FBX a person brought, typed by its own bytes: a
 * browser often reports no type for either, and the server keeps a file only
 * when its bytes are one of the two. Refused before anything is stored.
 */
export async function storeModelFile({
  file,
  put,
}: {
  file: File;
  /** The storage's `media.put`: stores the blob and returns its hash. */
  put: FlowStorage["media"]["put"];
}): Promise<{ blob: Blob; model: ModelRef }> {
  if (file.size > MAX_IMPORTED_MEDIA_BYTES) {
    throw new Error(OBJECT3D_MESSAGES.tooLarge);
  }
  const head = new Uint8Array(
    await file.slice(0, MODEL_SNIFF_BYTES).arrayBuffer()
  );
  const mime = sniffModelMime(head);
  if (mime === undefined) {
    throw new Error(OBJECT3D_MESSAGES.notAModel);
  }
  const blob = new Blob([file], { type: mime });
  const assetId = await put(blob);
  return {
    blob,
    model: { kind: "model", assetId, mime, size: blob.size, name: file.name },
  };
}
