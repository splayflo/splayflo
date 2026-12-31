import type {
  DepthConvention,
  DepthLighting,
  exportDepthLightFrames,
  exportDepthLightVideo,
} from "@splayflo/uikit";
import { depthLightFrameName } from "@/media/depthLightFrameName";
import { depthLightVideoName } from "@/media/depthLightVideoName";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type {
  ImageMediaRef,
  SceneFrames,
  VideoMediaRef,
} from "@/nodes/parallaxScene/types";
import type { FlowStorage } from "@/storage/types";

export type DepthLightRenderInput = {
  picture: ImageMediaRef;
  depth: ImageMediaRef;
  convention: DepthConvention;
  lighting: DepthLighting | null;
};

export type RenderDepthLightVideoOutcome =
  | { kind: "done"; media: VideoMediaRef }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

export type RenderDepthLightFramesOutcome =
  | { kind: "done"; frames: SceneFrames }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

/**
 * The picture and the depth map as URLs the export can load, read from the
 * asset store; revoked when `use` ends, whichever way it ends. A missing blob
 * fails the render with its name.
 */
async function withSources<T>(
  { picture, depth }: DepthLightRenderInput,
  media: FlowStorage["media"],
  use: (sources: { pictureSrc: string; depthSrc: string }) => Promise<T>
): Promise<T | { kind: "failed"; error: string }> {
  const pictureBlob = await media.get(picture.assetId);
  if (!pictureBlob) {
    return { kind: "failed", error: "The picture is no longer stored" };
  }
  const depthBlob = await media.get(depth.assetId);
  if (!depthBlob) {
    return { kind: "failed", error: "The depth map is no longer stored" };
  }
  const pictureSrc = URL.createObjectURL(pictureBlob);
  const depthSrc = URL.createObjectURL(depthBlob);
  try {
    return await use({ pictureSrc, depthSrc });
  } finally {
    URL.revokeObjectURL(pictureSrc);
    URL.revokeObjectURL(depthSrc);
  }
}

/**
 * Encodes every frame and stores the video on this device only: it is
 * recomputed from the inputs, so it never goes to the server (as Parallax
 * Scene's render). Never rejects; an abort before the video is stored is
 * "aborted" and stores nothing.
 */
export async function renderDepthLightVideo({
  input,
  media,
  exportVideo,
  signal,
  now,
  onProgress,
}: {
  input: DepthLightRenderInput;
  media: FlowStorage["media"];
  exportVideo: typeof exportDepthLightVideo;
  signal: AbortSignal;
  now: () => number;
  onProgress?: (done: number, total: number) => void;
}): Promise<RenderDepthLightVideoOutcome> {
  try {
    const rendered = await withSources(
      input,
      media,
      async (sources): Promise<RenderDepthLightVideoOutcome> => {
        const file = await exportVideo({
          ...sources,
          convention: input.convention,
          lighting: input.lighting,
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
          name: depthLightVideoName(now()),
        });
        return ref?.kind === "video"
          ? { kind: "done", media: ref }
          : {
              kind: "failed",
              error: "The video has no usable size or length",
            };
      }
    );
    return rendered;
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

/**
 * Draws the Start and End frames and stores them on this device only, as the
 * video is. Never rejects; an abort before both are stored is "aborted".
 */
export async function renderDepthLightFrames({
  input,
  media,
  exportFrames,
  signal,
  now,
}: {
  input: DepthLightRenderInput;
  media: FlowStorage["media"];
  exportFrames: typeof exportDepthLightFrames;
  signal: AbortSignal;
  now: () => number;
}): Promise<RenderDepthLightFramesOutcome> {
  try {
    const rendered = await withSources(
      input,
      media,
      async (sources): Promise<RenderDepthLightFramesOutcome> => {
        const stills = await exportFrames({
          ...sources,
          convention: input.convention,
          lighting: input.lighting,
          signal,
        });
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
            name: depthLightFrameName(finishedAt, moment),
          });
          return ref?.kind === "image" ? ref : null;
        };
        const start = await store(stills.start, "start");
        const end = await store(stills.end, "end");
        if (signal.aborted) {
          return { kind: "aborted" };
        }
        if (!(start && end)) {
          return {
            kind: "failed",
            error: "The frames have no usable size",
          };
        }
        return { kind: "done", frames: { start, end } };
      }
    );
    return rendered;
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
