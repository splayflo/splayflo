import type { GroupWireConnection } from "@splayflo/uikit";
import type { Edge } from "@xyflow/react";
import { appendFlowEdge } from "@/utils/appendFlowEdge";

/**
 * Applies a group release: every connection through `appendFlowEdge`, in
 * order, so duplicates are skipped, single sockets replace their wire, and new
 * edges go to the end (fan-in numbers of old wires do not move). A connection
 * whose node was deleted while the pointer was down is dropped.
 */
export function appendGroupEdges(
  edges: Edge[],
  connections: readonly GroupWireConnection[],
  singleInputHandles: ReadonlySet<string>,
  liveNodeIds: ReadonlySet<string>
): Edge[] {
  let next = edges;
  for (const connection of connections) {
    if (
      !(
        liveNodeIds.has(connection.source) && liveNodeIds.has(connection.target)
      )
    ) {
      continue;
    }
    next = appendFlowEdge(next, connection, singleInputHandles);
  }
  return next;
}
