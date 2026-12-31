import { DEPTH_LIGHT_STILL_MAX_PX } from "@/components/NodeUI/presets/DepthLight/constants";
import type { DepthLightMoment } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { fitLongSide } from "@/components/NodeUI/presets/ParallaxScene/utils/fitLongSide";
import {
  createDepthLightExport,
  type DepthLightExportInput,
} from "./createDepthLightExport";
import type { DepthLightStill } from "./exportDepthLightFrames";
import {
  type DepthLightExportDeps,
  resolveDepthLightExportDeps,
} from "./resolveDepthLightExportDeps";

/** One PNG of Start or End at the picture's own size, its long side capped at DEPTH_LIGHT_STILL_MAX_PX. */
export async function exportDepthLightStill(
  input: DepthLightExportInput & { moment: DepthLightMoment },
  deps: Partial<DepthLightExportDeps> = {}
): Promise<DepthLightStill> {
  const resolved = resolveDepthLightExportDeps(deps);
  const run = await createDepthLightExport(input, resolved);
  try {
    const size = fitLongSide(run.picture, DEPTH_LIGHT_STILL_MAX_PX);
    const surface = resolved.createSurface(size, "mp4");
    run.draw(input.moment === "start" ? 0 : 1, surface);
    const blob = await resolved.encodePng(surface);
    input.signal.throwIfAborted();
    return { blob, ...size };
  } finally {
    run.dispose();
  }
}
