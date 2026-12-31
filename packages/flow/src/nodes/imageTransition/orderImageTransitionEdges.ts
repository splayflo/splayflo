import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";

/** Keep canvas wire numbers, card roster and sequence order in agreement. */
export function orderImageTransitionEdges<E extends FaninEdge>(
  edges: readonly E[],
  nodeId: string,
  handle: string,
  order: readonly string[]
): E[] {
  const candidates = new Map(
    edges
      .filter((edge) => edge.target === nodeId && edge.targetHandle === handle)
      .map((edge) => [edge.id, edge])
  );
  const chosen = order.flatMap((id) => {
    const edge = candidates.get(id);
    return edge ? [edge] : [];
  });
  const ids = new Set(chosen.map((edge) => edge.id));
  let index = 0;
  return edges.map((edge) =>
    ids.has(edge.id) ? (chosen[index++] ?? edge) : edge
  );
}
