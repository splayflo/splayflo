import {
  createDepthLightRenderer,
  type DepthLightRenderer,
} from "@/components/NodeUI/presets/DepthLight/createDepthLightRenderer";
import type { DepthLightField } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { loadDepthLightPair } from "@/components/NodeUI/presets/DepthLight/utils/loadDepthLightPair";
import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import { encodeSurfacePng } from "@/components/NodeUI/presets/ParallaxScene/export/exportSceneFrames";
import type {
  EncoderModule,
  FrameSurface,
} from "@/components/NodeUI/presets/ParallaxScene/export/types";
import type {
  ParallaxExportFormat,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type DepthLightExportDeps = {
  loadPair: typeof loadDepthLightPair;
  /** The off-screen WebGL canvas an export draws with, and its renderer. */
  createRenderer: (
    image: HTMLImageElement,
    field: DepthLightField
  ) => {
    canvas: CanvasImageSource;
    renderer: Pick<DepthLightRenderer, "draw" | "dispose">;
  };
  createSurface: (
    size: ParallaxSize,
    format: ParallaxExportFormat
  ) => FrameSurface;
  loadEncoder: (format: ParallaxExportFormat) => Promise<EncoderModule>;
  encodePng: (surface: FrameSurface) => Promise<Blob>;
  yieldToPage: () => Promise<void>;
};

function createLightRenderer(image: HTMLImageElement, field: DepthLightField) {
  const canvas = document.createElement("canvas");
  const renderer = createDepthLightRenderer(canvas, image, field);
  return {
    canvas,
    renderer: {
      draw: renderer.draw,
      // Each export has a canvas of its own; a browser lets a page hold only
      // a few live contexts, so this one is given back, not left to the
      // garbage collector.
      dispose: () => {
        renderer.dispose();
        canvas
          .getContext("webgl2")
          ?.getExtension("WEBGL_lose_context")
          ?.loseContext();
      },
    },
  };
}

/** Parallax Scene's encoders, loaded on first export, never through UIKit's barrel. */
function loadEncoderModule(
  format: ParallaxExportFormat
): Promise<EncoderModule> {
  return format === "mp4"
    ? import("@/components/NodeUI/presets/ParallaxScene/export/encodeMp4")
    : import("@/components/NodeUI/presets/ParallaxScene/export/encodeGif");
}

const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/** The export's dependencies: what a test stands in, else the real ones. */
export function resolveDepthLightExportDeps(
  deps: Partial<DepthLightExportDeps> = {}
): DepthLightExportDeps {
  return {
    loadPair: deps.loadPair ?? loadDepthLightPair,
    createRenderer: deps.createRenderer ?? createLightRenderer,
    createSurface: deps.createSurface ?? createExportSurface,
    loadEncoder: deps.loadEncoder ?? loadEncoderModule,
    encodePng: deps.encodePng ?? encodeSurfacePng,
    yieldToPage: deps.yieldToPage ?? nextTask,
  };
}
