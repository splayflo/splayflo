import { DEPTH_LOOP_SECONDS } from "@/components/NodeUI/presets/DepthPreviewNode/constants";
import type { DepthPreviewSpeed } from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";

/**
 * Moves `progress` (0–1, wrapping) on by `delta` ms of a loop as long as
 * `speed` makes it. A frame counts for at most 50 ms, so a stalled tab does
 * not jump ahead. The pose lives in the progress, so a speed change keeps it.
 */
export function advanceLoopProgress(
  progress: number,
  delta: number,
  speed: DepthPreviewSpeed
): number {
  return (
    (progress + Math.min(delta, 50) / (DEPTH_LOOP_SECONDS[speed] * 1000)) % 1
  );
}
