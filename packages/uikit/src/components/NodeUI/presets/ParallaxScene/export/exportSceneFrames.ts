import { EXPORT_BACKGROUND } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ParallaxSceneFrames,
  ParallaxStillFile,
  SceneFrame,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawScene } from "@/components/NodeUI/presets/ParallaxScene/render/drawScene";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import { createExportSurface } from "./createExportSurface";
import type { FrameSurface } from "./types";

export type ExportSceneFramesDeps = {
  createSurface: typeof createExportSurface;
  draw: typeof drawScene;
  encodePng: (surface: FrameSurface) => Promise<Blob>;
};

export function encodeSurfacePng(surface: FrameSurface): Promise<Blob> {
  const { canvas } = surface;
  if (canvas instanceof HTMLCanvasElement) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("The frame has no picture")),
        "image/png"
      );
    });
  }
  return canvas.convertToBlob({ type: "image/png" });
}

/**
 * Draws the clip's Start and End and encodes each as a PNG, at the video's
 * size and on the video's kind of surface, so each equals the frame the
 * video shows at that moment. Start is the video's first frame. End is its
 * last when the clip plays once; there and back, it is the turn.
 */
export async function exportSceneFrames(
  {
    frame,
    move,
    signal,
  }: {
    frame: SceneFrame;
    move: Pick<SceneMove, "duration" | "easing" | "ramp" | "loop">;
    signal: AbortSignal;
  },
  deps: Partial<ExportSceneFramesDeps> = {}
): Promise<ParallaxSceneFrames> {
  const createSurface = deps.createSurface ?? createExportSurface;
  const draw = deps.draw ?? drawScene;
  const encodePng = deps.encodePng ?? encodeSurfacePng;
  signal.throwIfAborted();
  const size = frame.view.output;
  // The video's own surface: the same options draw the same pixels.
  const surface = createSurface(size, "mp4");
  const still = async (time: number): Promise<ParallaxStillFile> => {
    signal.throwIfAborted();
    draw(surface.context, {
      frame,
      progress: clipProgressAt(move, time),
      output: size,
      background: EXPORT_BACKGROUND,
    });
    const blob = await encodePng(surface);
    signal.throwIfAborted();
    return { blob, width: size.width, height: size.height };
  };
  const start = await still(0);
  const end = await still(move.duration);
  return { start, end };
}
