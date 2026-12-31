/** The shape ranking needs from an edge: identity plus where it lands. */
export type FaninEdge = {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
};

export type RankedFaninEdge<E extends FaninEdge> = { edge: E; index: number };

/**
 * 1-based rank of every live wire landing on `(targetNodeId, targetHandleId)`,
 * in array order — which is connect order, because `appendFlowEdge` appends and
 * nothing sorts the array. A wire whose source node is gone is dropped and
 * consumes no number, so survivors compact rather than leaving a hole.
 *
 * The single owner of fan-in numbering inside this package: the LLM node's
 * message assembly and the merge node both rank through it.
 */
export function rankFaninEdges<E extends FaninEdge>(
  edges: readonly E[],
  targetNodeId: string,
  targetHandleId: string,
  isLiveNode: (nodeId: string) => boolean
): readonly RankedFaninEdge<E>[] {
  const ranked: RankedFaninEdge<E>[] = [];
  for (const edge of edges) {
    if (edge.target !== targetNodeId || edge.targetHandle !== targetHandleId) {
      continue;
    }
    if (!isLiveNode(edge.source)) {
      continue;
    }
    ranked.push({ edge, index: ranked.length + 1 });
  }
  return ranked;
}
