import type { DepthLighting } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { lightingAt } from "@/components/NodeUI/presets/DepthLight/utils/lightingAt";
import {
  type PreparedDepthLight,
  prepareDepthLight,
} from "@/components/NodeUI/presets/DepthLight/utils/prepareDepthLight";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import type { FrameSurface } from "@/components/NodeUI/presets/ParallaxScene/export/types";
import type { ParallaxSize } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { DepthLightExportDeps } from "./resolveDepthLightExportDeps";

export type DepthLightExportInput = {
  pictureSrc: string;
  depthSrc: string;
  convention: DepthConvention;
  /** Null renders what Auto picks. */
  lighting: DepthLighting | null;
  signal: AbortSignal;
};

export type DepthLightExportRun = {
  prepared: PreparedDepthLight;
  picture: ParallaxSize;
  /** Draws the lighting at `progress` (0 Start, 1 End) and copies it onto `surface`. */
  draw: (progress: number, surface: FrameSurface) => void;
  dispose: () => void;
};

/**
 * What the three exports share: the pair loaded and prepared, and one
 * off-screen renderer. The caller disposes it.
 */
export async function createDepthLightExport(
  input: DepthLightExportInput,
  deps: DepthLightExportDeps
): Promise<DepthLightExportRun> {
  const { signal } = input;
  signal.throwIfAborted();
  const pair = await deps.loadPair(
    input.pictureSrc,
    input.depthSrc,
    input.convention,
    signal
  );
  signal.throwIfAborted();
  const prepared = prepareDepthLight(pair, input.lighting);
  const { canvas, renderer } = deps.createRenderer(pair.image, prepared.field);
  return {
    prepared,
    picture: {
      width: pair.image.naturalWidth,
      height: pair.image.naturalHeight,
    },
    // The WebGL buffer is copied in the task that drew it, before the
    // browser may clear it.
    draw: (progress, surface) => {
      renderer.draw(
        lightingAt(prepared.lighting, progress, prepared.aimDepths),
        { width: surface.width, height: surface.height }
      );
      surface.context.drawImage(canvas, 0, 0);
    },
    dispose: () => renderer.dispose(),
  };
}
