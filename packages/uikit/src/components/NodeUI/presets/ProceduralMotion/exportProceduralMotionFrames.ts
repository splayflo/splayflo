import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type { FrameSurface } from "@/components/NodeUI/presets/ParallaxScene/export/types";
import { createProceduralMotionRenderer } from "./createProceduralMotionRenderer";
import type { PreparedMotionAudio } from "./motionAudio";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";
import { getMotionFraming } from "./utils/getMotionFraming";
import { proceduralMotionFrameAt } from "./utils/proceduralMotionFrameAt";

/** Native review states, generated independently of the editor viewport. */
export async function exportProceduralMotionFrames(
  {
    scene,
    signal,
    audio,
  }: {
    scene: ProceduralMotionScene;
    audio?: PreparedMotionAudio;
    signal: AbortSignal;
  },
  deps: {
    renderer?: typeof createProceduralMotionRenderer;
    surface?: (size: { width: number; height: number }) => FrameSurface;
  } = {}
) {
  signal.throwIfAborted();
  if (scene.soundtrack && !audio) {
    throw new Error("Load the soundtrack before exporting.");
  }
  const renderer = await (deps.renderer ?? createProceduralMotionRenderer)(
    scene.generator
  );
  const { source, output, crop, wide } = getMotionFraming(scene);
  let cropped: FrameSurface | null = null;
  const capture = async (time: number) => {
    signal.throwIfAborted();
    renderer.draw(
      proceduralMotionFrameAt(
        scene,
        time,
        scene.soundtrack ? audio?.features : undefined
      ),
      source
    );
    cropped?.context.drawImage(renderer.canvas, -crop.x, 0);
    const canvas = cropped?.canvas ?? renderer.canvas;
    const blob =
      "convertToBlob" in canvas
        ? await canvas.convertToBlob({ type: "image/webp", quality: 1 })
        : await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/webp", 1)
          );
    if (blob?.type !== "image/webp") {
      throw new Error("This browser could not encode the frame as WebP.");
    }
    signal.throwIfAborted();
    return { blob, ...output };
  };
  try {
    if (wide) {
      cropped = deps.surface?.(output) ?? createExportSurface(output, "mp4");
    }
    return { start: await capture(0), end: await capture(scene.duration) };
  } finally {
    renderer.dispose();
  }
}
