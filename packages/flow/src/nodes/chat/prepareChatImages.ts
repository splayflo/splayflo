import { downscaleImage } from "@/assets/downscaleImage";
import { sha256Blob } from "@/assets/sha256Blob";
import type { ChatAttachment } from "@/chatHistory/types";
import { CHAT_IMAGE_MAX_DIMENSION } from "./constants";
import type { PlannedAttachment, PreparedChatImages } from "./types";

/**
 * Makes each planned image's 2000 px copy in memory and its attachment (the
 * copy's asset id is the hash of its bytes); stores nothing. Storing waits
 * until the send is sure to go out, so a refused send leaves no orphan copy.
 */
export async function prepareChatImages(
  planned: readonly PlannedAttachment[],
  getMedia: (hash: string) => Promise<Blob | undefined>,
  scale: typeof downscaleImage = downscaleImage
): Promise<PreparedChatImages | { error: string }> {
  const attachments: ChatAttachment[] = [];
  const copies = new Map<string, Blob>();
  for (const attachment of planned) {
    if (attachment.kind !== "image") {
      attachments.push(attachment);
      continue;
    }
    const { original } = attachment;
    let blob: Blob | undefined;
    let copy: Awaited<ReturnType<typeof downscaleImage>>;
    try {
      blob = await getMedia(original.assetId);
      if (!blob) {
        return { error: "An image in this conversation is no longer stored" };
      }
      copy = await scale(blob, CHAT_IMAGE_MAX_DIMENSION);
    } catch {
      return { error: "An image in this conversation could not be read" };
    }
    const assetId = await sha256Blob(copy.blob);
    copies.set(assetId, copy.blob);
    attachments.push({
      kind: "image",
      source: attachment.source,
      label: attachment.label,
      contentKey: attachment.contentKey,
      media: {
        kind: "image",
        assetId,
        mime: copy.blob.type || original.mime,
        size: copy.blob.size,
        width: copy.width,
        height: copy.height,
        name: original.name,
      },
    });
  }
  return { attachments, copies };
}
