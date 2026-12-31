/** The shape a reachability walk needs from an edge. */
export type FlowPathEdge = { source: string; target: string };

/**
 * True when `toNodeId` is reachable from `fromNodeId` by following edges
 * downstream. Used to refuse a wire that would feed a node its own output:
 * a live-recomputing node inside a loop never settles, because its value
 * genuinely differs on every pass and no equality guard can stop it.
 *
 * The visited set is what makes this terminate on a cyclic graph — loops are
 * legal on the canvas.
 */
export function hasFlowPath(
  edges: readonly FlowPathEdge[],
  fromNodeId: string,
  toNodeId: string
): boolean {
  const stack: string[] = [fromNodeId];
  const visited = new Set<string>();

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || visited.has(current)) {
      continue;
    }
    visited.add(current);

    for (const edge of edges) {
      if (edge.source !== current) {
        continue;
      }
      if (edge.target === toNodeId) {
        return true;
      }
      stack.push(edge.target);
    }
  }

  return false;
}
