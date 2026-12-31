import type { exportSceneFrames, SceneFrame, SceneMove } from "@splayflo/uikit";
import { parallaxSceneFrameName } from "@/media/parallaxSceneFrameName";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";
import type { ImageMediaRef, SceneFrames } from "./types";

export type RenderSceneFramesOutcome =
  | { kind: "done"; frames: SceneFrames }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

/**
 * Draws the Start and End frames and stores them on this device only, as the
 * video is: they are recomputed from the inputs. Never rejects; an abort
 * before both are stored is "aborted".
 */
export async function renderSceneFrames({
  frame,
  move,
  media,
  exportFrames,
  signal,
  now,
}: {
  frame: SceneFrame;
  move: SceneMove;
  media: FlowStorage["media"];
  exportFrames: typeof exportSceneFrames;
  signal: AbortSignal;
  now: () => number;
}): Promise<RenderSceneFramesOutcome> {
  try {
    const stills = await exportFrames({ frame, move, signal });
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const finishedAt = now();
    const store = async (
      still: { blob: Blob; width: number; height: number },
      moment: "start" | "end"
    ): Promise<ImageMediaRef | null> => {
      const blob =
        still.blob.type === "image/png"
          ? still.blob
          : new Blob([still.blob], { type: "image/png" });
      const assetId = await media.put(blob, { deviceOnly: true });
      const ref = buildMediaRef({
        assetId,
        blob,
        kind: "image",
        decoded: { width: still.width, height: still.height },
        name: parallaxSceneFrameName(finishedAt, moment),
      });
      return ref?.kind === "image" ? ref : null;
    };
    const start = await store(stills.start, "start");
    const end = await store(stills.end, "end");
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    if (!(start && end)) {
      return { kind: "failed", error: "The frames have no usable size" };
    }
    return { kind: "done", frames: { start, end } };
  } catch (error) {
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    return {
      kind: "failed",
      error:
        error instanceof Error ? error.message : "The frames could not be made",
    };
  }
}
