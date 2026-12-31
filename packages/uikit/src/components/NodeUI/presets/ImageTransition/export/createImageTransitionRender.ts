import { evenFitShortSide } from "@/components/NodeUI/presets/DepthLight/utils/evenFitShortSide";
import { IMAGE_TRANSITION_SHORT_SIDE } from "@/components/NodeUI/presets/ImageTransition/constants";
import { createImageTransitionRenderer } from "@/components/NodeUI/presets/ImageTransition/createImageTransitionRenderer";
import type {
  ImageTransitionScene,
  ImageTransitionSource,
} from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { loadImageTransitionSources } from "@/components/NodeUI/presets/ImageTransition/loadImageTransitionSources";
import { imageTransitionFrameAt } from "@/components/NodeUI/presets/ImageTransition/utils/imageTransitionFrameAt";
import { imageTransitionTimeline } from "@/components/NodeUI/presets/ImageTransition/utils/imageTransitionTimeline";
import type { FrameSurface } from "@/components/NodeUI/presets/ParallaxScene/export/types";

export type ImageTransitionRenderInput = {
  scene: ImageTransitionScene;
  sources: readonly ImageTransitionSource[];
  signal: AbortSignal;
};
export type ImageTransitionRenderRun = {
  size: { width: number; height: number };
  duration: number;
  fps: number;
  draw: (time: number, surface: FrameSurface) => void;
  dispose: () => void;
};

export async function createImageTransitionRender({
  scene,
  sources,
  signal,
}: ImageTransitionRenderInput): Promise<ImageTransitionRenderRun> {
  signal.throwIfAborted();
  const ordered = scene.order.flatMap((id) => {
    const source = sources.find((item) => item.id === id);
    return source ? [source] : [];
  });
  if (ordered.length === 0 || ordered.length !== scene.order.length) {
    throw new Error(
      "Every image in the sequence must be available before rendering."
    );
  }
  const images = await loadImageTransitionSources(ordered, signal);
  const first = images.get(ordered[0]?.id ?? "");
  if (!first) {
    throw new Error("The first image is unavailable.");
  }
  const renderer = createImageTransitionRenderer(images);
  const size = evenFitShortSide(
    { width: first.naturalWidth, height: first.naturalHeight },
    IMAGE_TRANSITION_SHORT_SIDE[scene.video.resolution]
  );
  return {
    size,
    duration: imageTransitionTimeline(scene).at(-1)?.end ?? 0,
    fps: scene.video.fps,
    dispose: () => renderer.dispose(),
    draw: (time, surface) => {
      signal.throwIfAborted();
      const frame = imageTransitionFrameAt(scene, time);
      if (!frame) {
        throw new Error("The sequence is empty.");
      }
      renderer.draw(frame, size);
      surface.context.drawImage(renderer.canvas, 0, 0);
    },
  };
}
