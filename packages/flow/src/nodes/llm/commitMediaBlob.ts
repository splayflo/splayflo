import { sniffImageMime } from "@splayflo/models/contracts/media/sniffImageMime";
import type { MediaRef } from "@/assets/types";
import { decodeMedia } from "@/media/decodeMedia";
import { kindFromMime } from "@/media/kindFromMime";
import { normalizeMimeType } from "@/media/normalizeMimeType";
import type { FlowStorage } from "@/storage/types";
import { buildMediaRef } from "./buildMediaRef";
import type { MediaJobModality } from "./types";

/**
 * Stores a job's result through `put` and decodes it for its size. A blob
 * whose type is not the job's kind is refused before anything is written.
 * The asset id is the hash `put` returns: the storage hashes the blob, once.
 */
export async function commitMediaBlob(
  blob: Blob,
  modality: MediaJobModality,
  put: FlowStorage["media"]["put"],
  expectedImageMime?: string
): Promise<MediaRef | { error: string }> {
  let verified = blob;
  if (expectedImageMime !== undefined) {
    const actual = sniffImageMime(
      new Uint8Array(await blob.slice(0, 12).arrayBuffer())
    );
    if (actual !== expectedImageMime) {
      return {
        error: `Replace requested ${expectedImageMime}, but the provider returned ${actual ?? "unrecognized image bytes"}. The original provider response remains on the job; no replacement version was added. Choose a model that honors the source format before running again.`,
      };
    }
    const declared = normalizeMimeType(blob.type);
    if (
      declared !== actual &&
      !(declared === "image/jpg" && actual === "image/jpeg")
    ) {
      return {
        error: `Replace received ${actual} bytes labeled ${blob.type || "without a MIME type"}. The original provider response remains on the job; no replacement version was added.`,
      };
    }
    // Canonicalize the verified JPEG alias, never change the encoded bytes.
    if (blob.type !== actual) {
      verified = new Blob([blob], { type: actual });
    }
  }
  const declaredKind = kindFromMime(verified.type);
  if (declaredKind !== modality) {
    return { error: "Provider returned an unsupported media type" };
  }
  const decoded = await decodeMedia(verified, declaredKind);
  const candidate = buildMediaRef({
    assetId: "pending",
    blob: verified,
    kind: declaredKind,
    decoded,
    // Named at history append, where the version number exists.
    name: "",
  });
  if (!candidate) {
    return { error: "Could not read media metadata" };
  }
  const assetId = await put(verified);
  return { ...candidate, assetId };
}
