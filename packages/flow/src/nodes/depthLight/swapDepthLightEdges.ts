import type { Edge } from "@xyflow/react";
import { appendFlowEdge } from "@/utils/appendFlowEdge";

/**
 * The canvas's edges with a Depth Light's two wires traded: the source on
 * Picture moves to Depth map and the one on Depth map to Picture. Each moved
 * wire is a new edge, since an edge's id names the socket it was made for.
 */
export function swapDepthLightEdges(
  edges: Edge[],
  nodeId: string,
  handles: { pictureHandle: string; depthHandle: string }
): Edge[] {
  const swapped: Record<string, string> = {
    [handles.pictureHandle]: handles.depthHandle,
    [handles.depthHandle]: handles.pictureHandle,
  };
  const moved = edges.filter(
    (edge) =>
      edge.target === nodeId &&
      typeof edge.targetHandle === "string" &&
      edge.targetHandle in swapped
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
          targetHandle: swapped[edge.targetHandle ?? ""] ?? null,
        },
        new Set()
      ),
    kept
  );
}
