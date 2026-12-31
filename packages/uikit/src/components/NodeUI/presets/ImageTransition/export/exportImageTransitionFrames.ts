import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type { FrameSurface } from "@/components/NodeUI/presets/ParallaxScene/export/types";
import {
  createImageTransitionRender,
  type ImageTransitionRenderInput,
  type ImageTransitionRenderRun,
} from "./createImageTransitionRender";

export type ImageTransitionStill = {
  blob: Blob;
  width: number;
  height: number;
};
type Deps = {
  prepare: (
    input: ImageTransitionRenderInput
  ) => Promise<ImageTransitionRenderRun>;
  surface: (size: { width: number; height: number }) => FrameSurface;
  encode: (surface: FrameSurface) => Promise<Blob>;
};

/** The exact first and last shader poses, encoded as separate WebP assets. */
export async function exportImageTransitionFrames(
  input: ImageTransitionRenderInput,
  deps: Partial<Deps> = {}
): Promise<{ start: ImageTransitionStill; end: ImageTransitionStill }> {
  const run = await (deps.prepare ?? createImageTransitionRender)(input);
  try {
    const surface = (
      deps.surface ?? ((size) => createExportSurface(size, "mp4"))
    )(run.size);
    const encode =
      deps.encode ??
      (async (target: FrameSurface) => {
        const canvas = target.canvas;
        const blob =
          "convertToBlob" in canvas
            ? await canvas.convertToBlob({ type: "image/webp", quality: 1 })
            : await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob(
                  (result) =>
                    result
                      ? resolve(result)
                      : reject(new Error("Could not encode the frame.")),
                  "image/webp",
                  1
                )
              );
        if (blob.type !== "image/webp") {
          throw new Error("This browser cannot encode WebP frames.");
        }
        return blob;
      });
    const still = async (time: number) => {
      input.signal.throwIfAborted();
      run.draw(time, surface);
      const blob = await encode(surface);
      input.signal.throwIfAborted();
      return { blob, ...run.size };
    };
    return { start: await still(0), end: await still(run.duration) };
  } finally {
    run.dispose();
  }
}
