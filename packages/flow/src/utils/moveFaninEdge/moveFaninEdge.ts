import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";

/**
 * Move one live wire on `(targetNodeId, targetHandleId)` from rank `from` to
 * rank `to`. Both ranks are 1-based and mean what `rankFaninEdges` means, so
 * the same `isLiveNode` predicate must be passed here and there.
 *
 * The matching wires sit at scattered positions in `edges`. Those positions are
 * held and only their contents are permuted, so every other edge — another
 * socket's wires, a group wire — keeps the array index it had. Fan-in order is
 * array order and nothing else records it.
 *
 * Any request that cannot move anything returns the input array itself.
 */
export function moveFaninEdge<E extends FaninEdge>(
  edges: readonly E[],
  targetNodeId: string,
  targetHandleId: string,
  isLiveNode: (nodeId: string) => boolean,
  from: number,
  to: number
): readonly E[] {
  const slots: number[] = [];
  for (const [position, edge] of edges.entries()) {
    if (edge.target !== targetNodeId || edge.targetHandle !== targetHandleId) {
      continue;
    }
    if (!isLiveNode(edge.source)) {
      continue;
    }
    slots.push(position);
  }
  const outOfRange =
    from < 1 || to < 1 || from > slots.length || to > slots.length;
  if (slots.length < 2 || from === to || outOfRange) {
    return edges;
  }
  const ranked = slots.map((position) => edges[position]);
  const [moved] = ranked.splice(from - 1, 1);
  ranked.splice(to - 1, 0, moved);
  const next = [...edges];
  for (const [rank, position] of slots.entries()) {
    next[position] = ranked[rank];
  }
  return next;
}
