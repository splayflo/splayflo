import {
  EXPORT_BACKGROUND,
  GIF_FPS,
  GIF_LONG_SIDE_PX,
  GIF_PALETTE_FRAMES,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ParallaxExportFile,
  ParallaxExportFormat,
  ParallaxSize,
  SceneFrame,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawScene } from "@/components/NodeUI/presets/ParallaxScene/render/drawScene";
import { clipFrameTimes } from "@/components/NodeUI/presets/ParallaxScene/utils/clipFrameTimes";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import { exportFileName } from "@/components/NodeUI/presets/ParallaxScene/utils/exportFileName";
import { fitLongSide } from "@/components/NodeUI/presets/ParallaxScene/utils/fitLongSide";
import { createExportSurface } from "./createExportSurface";
import type { EncoderModule, FrameSurface } from "./types";

export type ExportSceneDeps = {
  loadEncoder: (format: ParallaxExportFormat) => Promise<EncoderModule>;
  createSurface: (
    size: ParallaxSize,
    format: ParallaxExportFormat
  ) => FrameSurface;
  draw: typeof drawScene;
  yieldToPage: () => Promise<void>;
};

/** The encoders load here, on first export, never through UIKit's barrel. */
function loadEncoderModule(
  format: ParallaxExportFormat
): Promise<EncoderModule> {
  return format === "mp4" ? import("./encodeMp4") : import("./encodeGif");
}

const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Draws every frame of the timeline and hands each to the encoder, waiting
 * between frames so the page stays responsive. An abort stops it at the next
 * frame; the encoder is cancelled and nothing returns.
 */
export async function exportScene(
  {
    frame,
    move,
    format,
    signal,
    onProgress,
  }: {
    frame: SceneFrame;
    move: Pick<SceneMove, "duration" | "easing" | "ramp" | "loop" | "fps">;
    format: ParallaxExportFormat;
    signal: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  },
  deps: Partial<ExportSceneDeps> = {}
): Promise<ParallaxExportFile> {
  const loadEncoder = deps.loadEncoder ?? loadEncoderModule;
  const createSurface = deps.createSurface ?? createExportSurface;
  const draw = deps.draw ?? drawScene;
  const yieldToPage = deps.yieldToPage ?? nextTask;
  signal.throwIfAborted();
  const size =
    format === "gif"
      ? fitLongSide(frame.view.output, GIF_LONG_SIDE_PX)
      : frame.view.output;
  const fps = format === "gif" ? GIF_FPS : move.fps;
  const times = clipFrameTimes(move, fps);
  const encoder = await loadEncoder(format);
  signal.throwIfAborted();
  const surface = createSurface(size, format);
  const drawAt = (time: number) =>
    draw(surface.context, {
      frame,
      progress: clipProgressAt(move, time),
      output: size,
      background: EXPORT_BACKGROUND,
    });
  const paletteFrames: Uint8ClampedArray[] = [];
  if (format === "gif") {
    for (let sample = 0; sample < GIF_PALETTE_FRAMES; sample++) {
      const index = Math.round(
        (sample * (times.length - 1)) / (GIF_PALETTE_FRAMES - 1)
      );
      drawAt(times[index] ?? 0);
      paletteFrames.push(
        surface.context.getImageData(0, 0, size.width, size.height).data.slice()
      );
    }
  }
  const sink = await encoder.openSink({
    surface,
    fps,
    frameCount: times.length,
    paletteFrames,
  });
  try {
    for (const [index, time] of times.entries()) {
      signal.throwIfAborted();
      drawAt(time);
      await sink.add(index);
      onProgress?.(index + 1, times.length);
      await yieldToPage();
    }
    signal.throwIfAborted();
    const blob = await sink.finish();
    return {
      blob,
      format,
      name: exportFileName(format, size, fps),
      width: size.width,
      height: size.height,
      fps,
      frameCount: times.length,
      durationMs: Math.round((times.length / fps) * 1000),
    };
  } catch (error) {
    await sink.cancel();
    throw error;
  }
}
