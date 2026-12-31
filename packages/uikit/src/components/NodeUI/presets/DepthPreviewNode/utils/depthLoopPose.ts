import type { DepthLoopMotion } from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";

/**
 * Where the view points at `progress` (0–1) around the loop. Every path is
 * whole sine periods, so progress 1 is progress 0 and the loop has no seam.
 * x and y are in the renderer's −1…1; y stays at or above level, as the free
 * drift did, because looking down hides less behind near things.
 */
export function depthLoopPose(
  motion: DepthLoopMotion,
  progress: number
): { x: number; y: number } {
  const turn = progress * 2 * Math.PI;
  if (motion === "sway") {
    return { x: Math.sin(turn) * 0.8, y: -0.15 };
  }
  if (motion === "eight") {
    return { x: Math.sin(turn) * 0.65, y: (Math.sin(turn * 2) - 1) * 0.3 };
  }
  return { x: Math.sin(turn) * 0.65, y: (Math.cos(turn) - 1) * 0.3 };
}
