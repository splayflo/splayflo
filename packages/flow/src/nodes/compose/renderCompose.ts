import {
  type CompositionImage,
  type CompositionScene,
  FRAME_PRESETS,
  type renderComposition,
} from "@splayflo/uikit";
import { composeImageName } from "@/media/composeImageName";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";
import type { ComposeInput, ComposeRender, ImageMediaRef } from "./types";

export type RenderComposeOutcome =
  | { kind: "done"; render: ComposeRender }
  | { kind: "failed"; error: string; localWriteFailure?: true }
  | { kind: "aborted" };

/**
 * Draws the scene twice, with marks and clean, and stores both on this device
 * only (spec, "Rendering and freshness"). Each shown layer's file is read from
 * the device and handed to the renderer as an object URL, revoked when the
 * render ends. Never rejects; an abort before both are stored is "aborted".
 */
export async function renderCompose({
  scene,
  inputs,
  media,
  draw,
  signal,
  now,
}: {
  scene: CompositionScene;
  inputs: readonly ComposeInput[];
  media: Pick<FlowStorage["media"], "put" | "get">;
  draw: typeof renderComposition;
  signal: AbortSignal;
  now: () => number;
}): Promise<RenderComposeOutcome> {
  const urls: string[] = [];
  let localWriteFailure = false;
  try {
    const hidden = new Set(
      scene.layers.filter((layer) => layer.hidden).map((layer) => layer.id)
    );
    const images: CompositionImage[] = [];
    for (const input of inputs) {
      if (input.image === null || hidden.has(input.edgeId)) {
        images.push({ id: input.edgeId, label: input.label });
        continue;
      }
      const blob = await media.get(input.image.assetId);
      if (!blob) {
        return {
          kind: "failed",
          error: `Input ${input.index} (${input.label}) is not stored on this device`,
        };
      }
      const url = URL.createObjectURL(blob);
      urls.push(url);
      images.push({
        id: input.edgeId,
        label: input.label,
        source: { url, width: input.image.width, height: input.image.height },
      });
    }
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const marked = await draw({ scene, images, marks: true });
    const clean = await draw({ scene, images, marks: false });
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const finishedAt = now();
    const size = FRAME_PRESETS[scene.frame];
    const store = async (
      blob: Blob,
      which: "marked" | "clean"
    ): Promise<ImageMediaRef | null> => {
      let assetId: string;
      try {
        assetId = await media.put(blob, { deviceOnly: true });
      } catch (error) {
        localWriteFailure = true;
        throw error;
      }
      const ref = buildMediaRef({
        assetId,
        blob,
        kind: "image",
        decoded: size,
        name: composeImageName(finishedAt, which, blob.type),
      });
      return ref?.kind === "image" ? ref : null;
    };
    const image = await store(marked, "marked");
    // Stop pressed while the first image was stored keeps the second unstored.
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const cleanImage = await store(clean, "clean");
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    if (!(image && cleanImage)) {
      return { kind: "failed", error: "The render has no usable size" };
    }
    return { kind: "done", render: { image, clean: cleanImage } };
  } catch (error) {
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    return {
      kind: "failed",
      ...(localWriteFailure ? { localWriteFailure: true } : {}),
      error:
        error instanceof Error
          ? error.message
          : "The composition could not be rendered",
    };
  } finally {
    for (const url of urls) {
      URL.revokeObjectURL(url);
    }
  }
}
