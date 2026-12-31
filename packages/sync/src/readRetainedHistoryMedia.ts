import { isRecord } from "./isRecord";

const SHA256 = /^[0-9a-f]{64}$/;

/** An adopted result can retain extra bytes only for its matching History version. */
export function readRetainedHistoryMedia(
  attachment: unknown,
  media: unknown
): readonly string[] {
  if (
    !(isRecord(attachment) && isRecord(media)) ||
    typeof media.assetId !== "string" ||
    !SHA256.test(media.assetId) ||
    attachment.primaryAssetId !== media.assetId ||
    !Array.isArray(attachment.hashes)
  ) {
    return [];
  }
  return attachment.hashes.filter(
    (hash: unknown): hash is string =>
      typeof hash === "string" && SHA256.test(hash)
  );
}
