import { DEPTH_LIGHT_SHORT_SIDE } from "@/components/NodeUI/presets/DepthLight/constants";
import { evenFitShortSide } from "@/components/NodeUI/presets/DepthLight/utils/evenFitShortSide";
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

export type DepthLightStill = { blob: Blob; width: number; height: number };

/**
 * Draws the clip's Start and End and encodes each as a PNG, at the video's
 * size and on the video's kind of surface, so each equals the frame the video
 * shows at that moment. Start is the video's first frame. End is its last
 * when the clip plays once; there and back, it is the turn.
 */
export async function exportDepthLightFrames(
  input: DepthLightExportInput,
  deps: Partial<DepthLightExportDeps> = {}
): Promise<{ start: DepthLightStill; end: DepthLightStill }> {
  const resolved = resolveDepthLightExportDeps(deps);
  const run = await createDepthLightExport(input, resolved);
  try {
    const { video } = run.prepared.lighting;
    const size = evenFitShortSide(
      run.picture,
      DEPTH_LIGHT_SHORT_SIDE[video.resolution]
    );
    const surface = resolved.createSurface(size, "mp4");
    const times = clipFrameTimes(video, video.fps);
    const still = async (time: number): Promise<DepthLightStill> => {
      input.signal.throwIfAborted();
      run.draw(clipProgressAt(video, time), surface);
      const blob = await resolved.encodePng(surface);
      input.signal.throwIfAborted();
      return { blob, ...size };
    };
    const start = await still(times[0] ?? 0);
    const end = await still(
      video.loop === "once" ? (times.at(-1) ?? video.duration) : video.duration
    );
    return { start, end };
  } finally {
    run.dispose();
  }
}
