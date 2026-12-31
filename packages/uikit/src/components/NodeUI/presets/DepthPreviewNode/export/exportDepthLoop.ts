import { createDepthRenderer, type DepthRenderer } from "@splayflo/depth-scene";
import {
  DEPTH_EXPORT_GIF_FPS,
  DEPTH_EXPORT_GIF_LONG_SIDE_PX,
  DEPTH_EXPORT_GIF_PALETTE_FRAMES,
  DEPTH_EXPORT_MP4_FPS,
  DEPTH_EXPORT_MP4_LONG_SIDE_PX,
} from "@/components/NodeUI/presets/DepthPreviewNode/constants";
import type {
  DepthConvention,
  DepthExportFile,
  DepthExportFormat,
  DepthImageSize,
  DepthLoopMotion,
  DepthPreviewInput,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import { depthLoopPose } from "@/components/NodeUI/presets/DepthPreviewNode/utils/depthLoopPose";
import { evenFitLongSide } from "@/components/NodeUI/presets/DepthPreviewNode/utils/evenFitLongSide";
import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type {
  EncoderModule,
  FrameSurface,
} from "@/components/NodeUI/presets/ParallaxScene/export/types";
import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";

/** The off-screen WebGL canvas an export draws with, and its renderer. */
export type LoopRenderer = {
  canvas: CanvasImageSource;
  renderer: DepthRenderer;
};

export type ExportDepthLoopDeps = {
  loadImage: typeof loadStageImage;
  createRenderer: (
    original: HTMLImageElement,
    depth: HTMLImageElement,
    convention: DepthConvention
  ) => LoopRenderer;
  createSurface: (
    size: DepthImageSize,
    format: DepthExportFormat
  ) => FrameSurface;
  loadEncoder: (format: DepthExportFormat) => Promise<EncoderModule>;
  yieldToPage: () => Promise<void>;
};

function createLoopRenderer(
  original: HTMLImageElement,
  depth: HTMLImageElement,
  convention: DepthConvention
): LoopRenderer {
  const canvas = document.createElement("canvas");
  return {
    canvas,
    renderer: createDepthRenderer(canvas, original, depth, convention),
  };
}

/** Parallax Scene's encoders, loaded on first export, never through UIKit's barrel. */
function loadEncoderModule(format: DepthExportFormat): Promise<EncoderModule> {
  return format === "mp4"
    ? import("@/components/NodeUI/presets/ParallaxScene/export/encodeMp4")
    : import("@/components/NodeUI/presets/ParallaxScene/export/encodeGif");
}

const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Draws one trip around the loop with the preview's own shader, off screen,
 * and hands each frame to the encoder, waiting between frames so the page
 * stays responsive. Frame i is the pose at i / frameCount, so the last frame
 * is one step short of the first and the file loops without a repeated
 * frame. An abort stops it at the next frame; the encoder is cancelled and
 * nothing returns.
 */
export async function exportDepthLoop(
  {
    original,
    depth,
    convention,
    strength,
    motion,
    seconds,
    format,
    signal,
    onProgress,
  }: {
    original: DepthPreviewInput;
    depth: DepthPreviewInput;
    convention: DepthConvention;
    strength: number;
    motion: DepthLoopMotion;
    seconds: number;
    format: DepthExportFormat;
    signal: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  },
  deps: Partial<ExportDepthLoopDeps> = {}
): Promise<DepthExportFile> {
  const loadImage = deps.loadImage ?? loadStageImage;
  const createRenderer = deps.createRenderer ?? createLoopRenderer;
  const createSurface = deps.createSurface ?? createExportSurface;
  const loadEncoder = deps.loadEncoder ?? loadEncoderModule;
  const yieldToPage = deps.yieldToPage ?? nextTask;
  signal.throwIfAborted();
  const [image, map] = await Promise.all([
    loadImage(original.src, signal),
    loadImage(depth.src, signal),
  ]);
  signal.throwIfAborted();
  const size = evenFitLongSide(
    { width: image.naturalWidth, height: image.naturalHeight },
    format === "gif"
      ? DEPTH_EXPORT_GIF_LONG_SIDE_PX
      : DEPTH_EXPORT_MP4_LONG_SIDE_PX
  );
  const fps = format === "gif" ? DEPTH_EXPORT_GIF_FPS : DEPTH_EXPORT_MP4_FPS;
  const frameCount = Math.max(1, Math.round(seconds * fps));
  const encoder = await loadEncoder(format);
  signal.throwIfAborted();
  const { canvas, renderer } = createRenderer(image, map, convention);
  try {
    const surface = createSurface(size, format);
    // The WebGL buffer is copied in the task that drew it, before the
    // browser may clear it.
    const drawFrame = (index: number) => {
      const pose = depthLoopPose(motion, index / frameCount);
      renderer.draw(pose.x, pose.y, strength, size);
      surface.context.drawImage(canvas, 0, 0);
    };
    const paletteFrames: Uint8ClampedArray[] = [];
    if (format === "gif") {
      for (let sample = 0; sample < DEPTH_EXPORT_GIF_PALETTE_FRAMES; sample++) {
        drawFrame(
          Math.floor((sample * frameCount) / DEPTH_EXPORT_GIF_PALETTE_FRAMES)
        );
        paletteFrames.push(
          surface.context
            .getImageData(0, 0, size.width, size.height)
            .data.slice()
        );
      }
    }
    const sink = await encoder.openSink({
      surface,
      fps,
      frameCount,
      paletteFrames,
    });
    try {
      for (let index = 0; index < frameCount; index++) {
        signal.throwIfAborted();
        drawFrame(index);
        await sink.add(index);
        onProgress?.(index + 1, frameCount);
        await yieldToPage();
      }
      signal.throwIfAborted();
      const blob = await sink.finish();
      return {
        blob,
        format,
        name: `depth-preview_${motion}_${size.width}x${size.height}_${seconds}s.${format}`,
        width: size.width,
        height: size.height,
        fps,
        frameCount,
        durationMs: Math.round((frameCount / fps) * 1000),
      };
    } catch (error) {
      await sink.cancel();
      throw error;
    }
  } finally {
    renderer.dispose();
  }
}
