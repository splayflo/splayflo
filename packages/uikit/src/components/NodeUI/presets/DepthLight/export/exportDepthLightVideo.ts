import {
  DEPTH_LIGHT_GIF_FPS,
  DEPTH_LIGHT_GIF_LONG_SIDE_PX,
  DEPTH_LIGHT_SHORT_SIDE,
} from "@/components/NodeUI/presets/DepthLight/constants";
import { evenFitShortSide } from "@/components/NodeUI/presets/DepthLight/utils/evenFitShortSide";
import { evenFitLongSide } from "@/components/NodeUI/presets/DepthPreviewNode/utils/evenFitLongSide";
import { GIF_PALETTE_FRAMES } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { ParallaxExportFile } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clipFrameTimes } from "@/components/NodeUI/presets/ParallaxScene/utils/clipFrameTimes";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import {
  createDepthLightExport,
  type DepthLightExportInput,
} from "./createDepthLightExport";
import {
  type DepthLightExportDeps,
  resolveDepthLightExportDeps,
} from "./resolveDepthLightExportDeps";

/**
 * Draws every frame of the clip and hands each to the encoder, waiting
 * between frames so the page stays responsive. The MP4 is at the video's size
 * and rate; the GIF is 480 px on its long side at 20 fps, its palette read
 * from frames drawn first. An abort stops it at the next frame; the encoder
 * is canceled and nothing returns.
 */
export async function exportDepthLightVideo(
  input: DepthLightExportInput & {
    format: "mp4" | "gif";
    onProgress?: (done: number, total: number) => void;
  },
  deps: Partial<DepthLightExportDeps> = {}
): Promise<ParallaxExportFile> {
  const { format, signal, onProgress } = input;
  const resolved = resolveDepthLightExportDeps(deps);
  const run = await createDepthLightExport(input, resolved);
  try {
    const { video } = run.prepared.lighting;
    const videoSize = evenFitShortSide(
      run.picture,
      DEPTH_LIGHT_SHORT_SIDE[video.resolution]
    );
    const size =
      format === "gif"
        ? evenFitLongSide(videoSize, DEPTH_LIGHT_GIF_LONG_SIDE_PX)
        : videoSize;
    const fps = format === "gif" ? DEPTH_LIGHT_GIF_FPS : video.fps;
    const times = clipFrameTimes(video, fps);
    const encoder = await resolved.loadEncoder(format);
    signal.throwIfAborted();
    const surface = resolved.createSurface(size, format);
    const drawAt = (time: number) =>
      run.draw(clipProgressAt(video, time), surface);
    const paletteFrames: Uint8ClampedArray[] = [];
    if (format === "gif") {
      for (let sample = 0; sample < GIF_PALETTE_FRAMES; sample++) {
        const index = Math.round(
          (sample * (times.length - 1)) / (GIF_PALETTE_FRAMES - 1)
        );
        drawAt(times[index] ?? 0);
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
      frameCount: times.length,
      paletteFrames,
    });
    try {
      for (const [index, time] of times.entries()) {
        signal.throwIfAborted();
        drawAt(time);
        await sink.add(index);
        onProgress?.(index + 1, times.length);
        await resolved.yieldToPage();
      }
      signal.throwIfAborted();
      const blob = await sink.finish();
      return {
        blob,
        format,
        name: `depth-light_${size.width}x${size.height}_${fps}fps.${format}`,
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
  } finally {
    run.dispose();
  }
}
