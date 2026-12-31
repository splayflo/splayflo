import type {
  ParallaxExportFormat,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { FrameSurface } from "./types";

/**
 * The canvas an export draws on. The video, the GIF and the Start and End
 * frames all draw on one made here, so a frame and the video's frame at the
 * same moment come from a surface with the same options.
 */
export function createExportSurface(
  size: ParallaxSize,
  format: ParallaxExportFormat
): FrameSurface {
  const canvas =
    typeof OffscreenCanvas === "undefined"
      ? null
      : new OffscreenCanvas(size.width, size.height);
  // A GIF reads every frame back; video goes to the encoder from the GPU.
  const context =
    canvas?.getContext("2d", { willReadFrequently: format === "gif" }) ?? null;
  if (!(canvas && context)) {
    throw new Error("This browser cannot render video frames");
  }
  return { canvas, context, width: size.width, height: size.height };
}
