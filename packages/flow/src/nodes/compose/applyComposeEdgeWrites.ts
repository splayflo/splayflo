import type { Edge } from "@xyflow/react";
import { moveFaninEdge } from "@/utils/moveFaninEdge/moveFaninEdge";
import { COMPOSE_LAYER_KEY } from "./constants";
import type { ComposeWrites } from "./planComposeWrites";

/**
 * The edges after one action's wire writes: layer settings onto their wires
 * into compose-in, removed layers' wires gone, a moved layer's wire at its new
 * rank. Every other edge keeps its place and its data.
 */
export function applyComposeEdgeWrites(
  edges: readonly Edge[],
  nodeId: string,
  inHandle: string,
  isLiveNode: (nodeId: string) => boolean,
  writes: Pick<ComposeWrites, "layers" | "removed" | "move">
): Edge[] {
  const removed = new Set(writes.removed);
  const ours = (edge: Edge) =>
    edge.target === nodeId && edge.targetHandle === inHandle;
  const written = edges.flatMap((edge) => {
    if (ours(edge) && removed.has(edge.id)) {
      return [];
    }
    const settings = writes.layers[edge.id];
    return settings && ours(edge)
      ? [{ ...edge, data: { ...edge.data, [COMPOSE_LAYER_KEY]: settings } }]
      : [edge];
  });
  return writes.move
    ? [
        ...moveFaninEdge(
          written,
          nodeId,
          inHandle,
          isLiveNode,
          writes.move.from,
          writes.move.to
        ),
      ]
    : written;
}
