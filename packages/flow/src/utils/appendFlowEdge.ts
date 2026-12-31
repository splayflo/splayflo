import type { Connection, Edge } from "@xyflow/react";
import { addEdge } from "@xyflow/react";

export function appendFlowEdge(
  edges: Edge[],
  connection: Connection,
  singleInputHandles: ReadonlySet<string>
): Edge[] {
  const isSingleInputTarget =
    typeof connection.targetHandle === "string" &&
    singleInputHandles.has(connection.targetHandle);

  const filteredEdges = isSingleInputTarget
    ? edges.filter(
        (edge) =>
          !(
            edge.target === connection.target &&
            edge.targetHandle === connection.targetHandle
          )
      )
    : edges;

  const flowConnection = {
    ...connection,
    data: { state: "idle" },
    type: "flow",
  };

  const next = addEdge(flowConnection, filteredEdges);
  const added = next.at(-1);
  // A connection transform can retain this connection's deterministic ID
  // on different endpoints. Keep that existing identity and rekey only the
  // new wire; endpoint-duplicate rejection still belongs to addEdge.
  if (
    next.length > filteredEdges.length &&
    added &&
    filteredEdges.some((edge) => edge.id === added.id)
  ) {
    return [...filteredEdges, { ...added, id: crypto.randomUUID() }];
  }
  return next;
}
