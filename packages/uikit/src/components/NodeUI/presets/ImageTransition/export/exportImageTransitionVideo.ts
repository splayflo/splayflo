import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type {
  FrameSink,
  FrameSurface,
} from "@/components/NodeUI/presets/ParallaxScene/export/types";
import {
  createImageTransitionRender,
  type ImageTransitionRenderInput,
  type ImageTransitionRenderRun,
} from "./createImageTransitionRender";

export type ImageTransitionExportDeps = {
  prepare: (
    input: ImageTransitionRenderInput
  ) => Promise<ImageTransitionRenderRun>;
  surface: (size: { width: number; height: number }) => FrameSurface;
  sink: (
    surface: FrameSurface,
    fps: number,
    frames: number
  ) => Promise<FrameSink>;
  yield: () => Promise<void>;
};
export async function exportImageTransitionVideo(
  input: ImageTransitionRenderInput & {
    onProgress?: (done: number, total: number) => void;
  },
  deps: Partial<ImageTransitionExportDeps> = {}
) {
  const prepare = deps.prepare ?? createImageTransitionRender;
  const run = await prepare(input);
  let sink: FrameSink | null = null;
  try {
    const count = Math.max(2, Math.round(run.duration * run.fps));
    const surface = (
      deps.surface ?? ((size) => createExportSurface(size, "mp4"))
    )(run.size);
    sink = await (
      deps.sink ??
      (async (target, fps, frameCount) => {
        const encoder = await import(
          "@/components/NodeUI/presets/ParallaxScene/export/encodeMp4"
        );
        return encoder.openSink({
          surface: target,
          fps,
          frameCount,
          paletteFrames: [],
        });
      })
    )(surface, run.fps, count);
    for (let index = 0; index < count; index++) {
      input.signal.throwIfAborted();
      // A closed cycle excludes the duplicate first frame at its end.
      run.draw(
        (index / (input.scene.loop ? count : count - 1)) * run.duration,
        surface
      );
      await sink.add(index);
      input.onProgress?.(index + 1, count);
      await (
        deps.yield ??
        (() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
      )();
    }
    input.signal.throwIfAborted();
    const blob = await sink.finish();
    return {
      blob,
      width: run.size.width,
      height: run.size.height,
      fps: run.fps,
      durationMs: Math.round((count / run.fps) * 1000),
      name: `image-transition_${run.size.width}x${run.size.height}.mp4`,
    };
  } catch (error) {
    await sink?.cancel();
    throw error;
  } finally {
    run.dispose();
  }
}
