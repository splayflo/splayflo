import type {
  ModelLook,
  ModelNote,
  ModelRect,
  ModelView,
  renderModelView,
} from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import type { DecodedMedia } from "@/media/validateDecodedMedia";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";

export const VIEW_IMAGE_NAME = "3d-model-view.png";

export type DrawModelViewOutcome =
  | {
      kind: "done";
      ref: Extract<MediaRef, { kind: "image" }>;
      /** What the file needs said under the picture. */
      notes: readonly ModelNote[];
      /** Where the picture was cut from its square frame. */
      crop: ModelRect;
    }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

/**
 * Draws the model's View at its angle, in its light and shading, and stores the PNG on this device only
 * (`deviceOnly`, as Compose stores its render): each device draws its own, so
 * no picture is uploaded. Never rejects; an abort before the PNG is stored
 * stores nothing.
 */
export async function drawModelView({
  model,
  view,
  look,
  media,
  render,
  decode,
  signal,
}: {
  model: Extract<MediaRef, { kind: "model" }>;
  view: ModelView;
  look: ModelLook;
  media: Pick<FlowStorage["media"], "get" | "put">;
  render: typeof renderModelView;
  decode: (blob: Blob) => Promise<DecodedMedia>;
  signal: AbortSignal;
}): Promise<DrawModelViewOutcome> {
  try {
    const file = await media.get(model.assetId);
    if (file === undefined) {
      return {
        kind: "failed",
        error: "The model file is not stored on this device",
      };
    }
    const { png, notes, crop } = await render({
      bytes: await file.arrayBuffer(),
      mediaType: model.mime,
      view,
      look,
    });
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const decoded = await decode(png);
    const assetId = await media.put(png, { deviceOnly: true });
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const ref = buildMediaRef({
      assetId,
      blob: png,
      kind: "image",
      decoded,
      name: VIEW_IMAGE_NAME,
    });
    if (ref?.kind !== "image") {
      return { kind: "failed", error: "The view has no usable size" };
    }
    return { kind: "done", ref, notes, crop };
  } catch (cause) {
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    return {
      kind: "failed",
      error:
        cause instanceof Error ? cause.message : "The view could not be drawn",
    };
  }
}
