import type { FlowPathEdge } from "@/utils/hasFlowPath/hasFlowPath";
import { hasFlowPath } from "@/utils/hasFlowPath/hasFlowPath";
import {
  type FaninEdge,
  rankFaninEdges,
} from "@/utils/rankFaninEdges/rankFaninEdges";
import type { MergeWire } from "./types";

export function mergeWires(
  edges: readonly (FaninEdge & FlowPathEdge)[],
  mergeNodeId: string,
  inHandle: string,
  isLiveNode: (nodeId: string) => boolean
): readonly MergeWire[] {
  return rankFaninEdges(edges, mergeNodeId, inHandle, isLiveNode).map(
    ({ edge, index }) => ({
      edgeId: edge.id,
      source: edge.source,
      sourceHandle: edge.sourceHandle ?? null,
      index,
      loops: hasFlowPath(edges, mergeNodeId, edge.source),
    })
  );
}
