import type { exportScene, SceneFrame, SceneMove } from "@splayflo/uikit";
import { parallaxSceneVideoName } from "@/media/parallaxSceneVideoName";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";
import type { VideoMediaRef } from "./types";

export type RenderSceneOutcome =
  | { kind: "done"; media: VideoMediaRef }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

/**
 * Encodes every frame and stores the video on this device only: it is
 * recomputed from the inputs and every change makes a new one, so it never
 * goes to the server (as Merge Video's render). Never rejects; an abort
 * before the video is stored is "aborted" and stores nothing.
 */
export async function renderScene({
  frame,
  move,
  media,
  exportVideo,
  signal,
  now,
  onProgress,
}: {
  frame: SceneFrame;
  move: SceneMove;
  media: FlowStorage["media"];
  exportVideo: typeof exportScene;
  signal: AbortSignal;
  now: () => number;
  onProgress?: (done: number, total: number) => void;
}): Promise<RenderSceneOutcome> {
  try {
    const file = await exportVideo({
      frame,
      move,
      format: "mp4",
      signal,
      onProgress,
    });
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    const blob =
      file.blob.type === "video/mp4"
        ? file.blob
        : new Blob([file.blob], { type: "video/mp4" });
    const assetId = await media.put(blob, { deviceOnly: true });
    const ref = buildMediaRef({
      assetId,
      blob,
      kind: "video",
      decoded: {
        width: file.width,
        height: file.height,
        durationMs: file.durationMs,
      },
      name: parallaxSceneVideoName(now()),
    });
    if (ref?.kind !== "video") {
      return {
        kind: "failed",
        error: "The video has no usable size or length",
      };
    }
    return { kind: "done", media: ref };
  } catch (error) {
    if (signal.aborted) {
      return { kind: "aborted" };
    }
    return {
      kind: "failed",
      error:
        error instanceof Error ? error.message : "The video could not be made",
    };
  }
}
