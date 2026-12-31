import { formatFps } from "@/nodes/mergeVideo/formatFps";
import type { VideoMediaRef } from "./types";

/** The input row's summary of the source video. */
export function describeUpscaleSource(
  source: Pick<VideoMediaRef, "width" | "height" | "durationMs">,
  fps: number | null
): string {
  return [
    `${source.width}×${source.height}`,
    ...(fps === null ? [] : [`${formatFps(fps)} fps`]),
    `${(source.durationMs / 1000).toFixed(1)} s`,
  ].join(" · ");
}
