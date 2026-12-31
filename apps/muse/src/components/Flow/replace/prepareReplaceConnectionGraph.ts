import {
  createFlowNode,
  type FlowNodeSpec,
  nodeSize,
  type PrepareConnectionGraph,
  resolveReplaceInputRoles,
} from "@splayflo/flow";
import type { Node } from "@xyflow/react";
import { placeReplaceCoalesce } from "./placeReplaceCoalesce";

/** Muse's topology policy, called only for newly committed connection gestures. */
export function prepareReplaceConnectionGraph(config: {
  replaceKind: string;
  replaceIn: string;
  replaceOut: string;
  coalesce: FlowNodeSpec<Record<string, unknown>>;
  primary: string;
  fallback: string;
  out: string;
  isImageSource: (node: Node, handle: string) => boolean;
}): PrepareConnectionGraph {
  return (graph, addedEdgeIds) => {
    let nodes = graph.nodes;
    let edges = graph.edges;
    const affected = new Set(
      edges
        .filter(
          (edge) =>
            addedEdgeIds.has(edge.id) && edge.targetHandle === config.replaceIn
        )
        .map((edge) => edge.target)
    );
    for (const id of affected) {
      const replace = nodes.find(
        (node) => node.id === id && node.data.kind === config.replaceKind
      );
      if (!replace) {
        continue;
      }
      const sources = resolveReplaceInputRoles({
        nodeId: id,
        inHandle: config.replaceIn,
        edges,
        nodes,
      }).filter((input) => input.role === "sourceImage");
      const input = sources[0];
      if (
        sources.length !== 1 ||
        !input ||
        input.issue ||
        !addedEdgeIds.has(input.edge.id)
      ) {
        continue;
      }
      const incoming = input.edge;
      const source = nodes.find((node) => node.id === incoming.source);
      if (
        !source ||
        source.id === id ||
        source.data.kind === config.coalesce.kind ||
        !incoming.sourceHandle ||
        !config.isImageSource(source, incoming.sourceHandle)
      ) {
        continue;
      }
      const coalesce = createFlowNode(config.coalesce, crypto.randomUUID());
      coalesce.position = placeReplaceCoalesce(
        replace,
        nodeSize(coalesce),
        nodes
      );
      nodes = [...nodes, coalesce];
      edges = [
        ...edges.map((edge) =>
          edge.id === incoming.id
            ? { ...edge, source: coalesce.id, sourceHandle: config.out }
            : edge
        ),
        {
          id: crypto.randomUUID(),
          source: source.id,
          sourceHandle: incoming.sourceHandle,
          target: coalesce.id,
          targetHandle: config.fallback,
          type: "flow",
          data: { state: "idle" },
        },
        {
          id: crypto.randomUUID(),
          source: id,
          sourceHandle: config.replaceOut,
          target: coalesce.id,
          targetHandle: config.primary,
          type: "flow",
          data: { state: "idle" },
        },
      ];
    }
    return nodes === graph.nodes ? graph : { nodes, edges };
  };
}
