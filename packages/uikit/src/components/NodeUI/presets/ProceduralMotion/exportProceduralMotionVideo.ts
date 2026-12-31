import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type {
  FrameSink,
  FrameSurface,
} from "@/components/NodeUI/presets/ParallaxScene/export/types";
import { createProceduralMotionRenderer } from "./createProceduralMotionRenderer";
import { fitMotionSoundtrack } from "./fitMotionSoundtrack";
import type { PreparedMotionAudio } from "./motionAudio";
import type {
  ProceduralMotionRenderer,
  ProceduralMotionScene,
} from "./ProceduralMotion.types";
import { getMotionFraming } from "./utils/getMotionFraming";
import { proceduralMotionFrameAt } from "./utils/proceduralMotionFrameAt";

type Input = {
  scene: ProceduralMotionScene;
  audio?: PreparedMotionAudio;
  signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};
type Deps = {
  renderer: (
    generator: ProceduralMotionScene["generator"]
  ) => Promise<ProceduralMotionRenderer>;
  surface: (size: { width: number; height: number }) => FrameSurface;
  sink: (
    surface: FrameSurface,
    count: number,
    soundtrack?: AudioBuffer
  ) => Promise<FrameSink>;
  yield: () => Promise<void>;
};
export async function exportProceduralMotionVideo(
  input: Input,
  deps: Partial<Deps> = {}
) {
  input.signal.throwIfAborted();
  const audio = input.scene.soundtrack ? input.audio : undefined;
  if (input.scene.soundtrack && !audio) {
    throw new Error("Load the soundtrack before exporting.");
  }
  const renderer = await (deps.renderer ?? createProceduralMotionRenderer)(
    input.scene.generator
  );
  let sink: FrameSink | null = null;
  const { source, output, crop } = getMotionFraming(input.scene);
  const fps = 30;
  const count = Math.max(2, Math.round(input.scene.duration * fps));
  try {
    const surface =
      deps.surface?.(output) ?? createExportSurface(output, "mp4");
    sink = await (
      deps.sink ??
      (async (surface, count, soundtrack) => {
        const { openSink } = await import(
          "@/components/NodeUI/presets/ParallaxScene/export/encodeMp4"
        );
        return openSink({
          surface,
          fps,
          frameCount: count,
          paletteFrames: [],
          soundtrack,
        });
      })
    )(
      surface,
      count,
      audio ? fitMotionSoundtrack(audio.buffer, count / fps) : undefined
    );
    for (let index = 0; index < count; index++) {
      input.signal.throwIfAborted();
      renderer.draw(
        proceduralMotionFrameAt(input.scene, index / fps, audio?.features),
        source
      );
      surface.context.drawImage(renderer.canvas, -crop.x, 0);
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
      ...output,
      fps,
      durationMs: Math.round((count / fps) * 1000),
      name: `procedural-motion_${input.scene.generator}.mp4`,
    };
  } catch (error) {
    await sink?.cancel();
    throw error;
  } finally {
    renderer.dispose();
  }
}
