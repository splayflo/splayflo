import { appendFlowEdge } from "@splayflo/flow";
import type { Edge } from "@xyflow/react";
import {
  DEPTH_PREVIEW_DEPTH_HANDLE,
  DEPTH_PREVIEW_ORIGINAL_HANDLE,
} from "@/components/Flow/constants";

const SWAPPED: Record<string, string> = {
  [DEPTH_PREVIEW_ORIGINAL_HANDLE]: DEPTH_PREVIEW_DEPTH_HANDLE,
  [DEPTH_PREVIEW_DEPTH_HANDLE]: DEPTH_PREVIEW_ORIGINAL_HANDLE,
};

/**
 * The canvas's edges with a Depth Preview's two wires traded: the source on
 * Original moves to Depth and the one on Depth to Original. Each moved wire
 * is a new edge, since an edge's id names the socket it was made for.
 */
export function swapDepthPreviewEdges(edges: Edge[], nodeId: string): Edge[] {
  const moved = edges.filter(
    (edge) =>
      edge.target === nodeId &&
      typeof edge.targetHandle === "string" &&
      edge.targetHandle in SWAPPED
  );
  if (moved.length === 0) {
    return edges;
  }
  const kept = edges.filter((edge) => !moved.includes(edge));
  return moved.reduce(
    (next, edge) =>
      appendFlowEdge(
        next,
        {
          source: edge.source,
          sourceHandle: edge.sourceHandle ?? null,
          target: nodeId,
          targetHandle: SWAPPED[edge.targetHandle ?? ""] ?? null,
        },
        new Set()
      ),
    kept
  );
}
