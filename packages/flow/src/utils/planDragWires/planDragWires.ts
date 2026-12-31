import type { Connection, Edge, Node } from "@xyflow/react";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import type { FlowRegistry } from "@/registry/types";
import { getNodeKind } from "@/utils/getNodeKind";
import { isRecord } from "@/utils/isRecord";

/**
 * The wires a node of `kind`, created by pulling a wire out of `from`, starts
 * with, when its definition plans them (`wiresFromDrag`). Each wire must pass
 * the registry's validation; an empty answer leaves the caller's one default
 * wire. Wires into `from` its definition sets aside (Exclude) are not counted.
 */
export function planDragWires(args: {
  registry: FlowRegistry<Record<string, unknown>>;
  nodes: readonly Node[];
  edges: readonly Edge[];
  kind: string;
  newNodeId: string;
  from: { nodeId: string; handle: string };
}): Connection[] {
  const { registry, nodes, edges, kind, newNodeId, from } = args;
  const plan = registry.definitions.get(kind)?.wiresFromDrag;
  if (!plan) {
    return [];
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const dataOf = (id: string) => {
    const data = byId.get(id)?.data;
    return isRecord(data) ? data : undefined;
  };
  const fromKind = getNodeKind(byId.get(from.nodeId));
  const fromDefinition =
    fromKind === undefined ? undefined : registry.definitions.get(fromKind);
  const wiresIntoFrom = edges
    .filter(
      (edge) =>
        edge.target === from.nodeId &&
        !(
          fromDefinition?.isExcludedInput?.(
            edge,
            dataOf(from.nodeId),
            (handle) =>
              edges.some(
                (wire) =>
                  wire.target === from.nodeId && wire.targetHandle === handle
              )
          ) ?? false
        )
    )
    .map((edge) => ({
      source: edge.source,
      sourceHandle: edge.sourceHandle ?? null,
      datatype: resolveOutputDatatype(
        registry,
        edge.sourceHandle,
        dataOf(edge.source)
      ),
    }));
  const wires = plan({ from, wiresIntoFrom });
  const connections = wires.map(
    (wire): Connection => ({
      source: wire.source,
      sourceHandle: wire.sourceHandle,
      target: newNodeId,
      targetHandle: wire.targetHandle,
    })
  );
  return connections.every((connection) =>
    registry.isValidConnection(
      getNodeKind(byId.get(connection.source)),
      connection.sourceHandle,
      kind,
      connection.targetHandle,
      { sourceData: dataOf(connection.source) }
    )
  )
    ? connections
    : [];
}
