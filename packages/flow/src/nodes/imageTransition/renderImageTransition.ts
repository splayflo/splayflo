import {
  exportImageTransitionFrames,
  exportImageTransitionVideo,
} from "@splayflo/uikit";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { SceneFrames, VideoMediaRef } from "@/nodes/parallaxScene/types";
import type { FlowStorage } from "@/storage/types";
import type { ImageTransitionNodeConfig, ImageTransitionPlan } from "./types";
import { withImageTransitionSources } from "./withImageTransitionSources";

/** Exports a frozen snapshot; the caller separately guards its final canvas write. */
export async function renderImageTransition({
  plan,
  media,
  config,
  signal,
  wanted,
  onProgress,
}: {
  plan: Extract<ImageTransitionPlan, { kind: "ready" }>;
  media: FlowStorage["media"];
  config: ImageTransitionNodeConfig;
  signal: AbortSignal;
  wanted: { frames: boolean; video: boolean };
  onProgress?: (done: number, total: number) => void;
}): Promise<{ media?: VideoMediaRef; frames?: SceneFrames }> {
  return withImageTransitionSources(
    plan.images,
    media,
    signal,
    async (sources) => {
      const input = { scene: plan.scene, sources, signal };
      const result: { media?: VideoMediaRef; frames?: SceneFrames } = {};
      const stamp = Date.now();
      if (wanted.frames) {
        const stills = await (
          config.exportFrames ?? exportImageTransitionFrames
        )(input);
        const save = async (
          still: typeof stills.start,
          moment: "start" | "end"
        ) => {
          signal.throwIfAborted();
          const assetId = await media.put(still.blob, { deviceOnly: true });
          signal.throwIfAborted();
          const ref = buildMediaRef({
            assetId,
            blob: still.blob,
            kind: "image",
            decoded: { width: still.width, height: still.height },
            name: `image-transition_${stamp}_${moment}.webp`,
          });
          if (ref?.kind !== "image") {
            throw new Error("The frame has no usable size.");
          }
          return ref;
        };
        result.frames = {
          start: await save(stills.start, "start"),
          end: await save(stills.end, "end"),
        };
      }
      if (wanted.video) {
        const file = await (config.exportVideo ?? exportImageTransitionVideo)({
          ...input,
          onProgress,
        });
        signal.throwIfAborted();
        const assetId = await media.put(file.blob, { deviceOnly: true });
        signal.throwIfAborted();
        const ref = buildMediaRef({
          assetId,
          blob: file.blob,
          kind: "video",
          decoded: {
            width: file.width,
            height: file.height,
            durationMs: file.durationMs,
          },
          name: `image-transition_${stamp}.mp4`,
        });
        if (ref?.kind !== "video") {
          throw new Error("The video has no usable size or duration.");
        }
        result.media = ref;
      }
      return result;
    }
  );
}
