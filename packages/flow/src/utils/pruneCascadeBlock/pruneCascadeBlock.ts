import type { NodeState } from "@splayflo/uikit";
import { sourceBlocksCascade } from "@/utils/sourceBlocksCascade/sourceBlocksCascade";

/**
 * What of a blocked cascade still blocks. A blocked wire stays while it exists
 * and still leads, through the wires on the canvas now, to the node that was
 * run; a blocker stays while `sourceBlocksCascade` holds and one of its wires
 * stays. Unwiring what needed the blocker, or deleting the node that was run,
 * ends the block as surely as fixing the blocker does.
 */
export function pruneCascadeBlock(
  block: {
    targetNodeId: string;
    nodeIds: readonly string[];
    edgeIds: readonly string[];
  },
  canvas: {
    edges: readonly { id: string; source: string; target: string }[];
    states: Readonly<Record<string, NodeState>>;
    runnerIds: ReadonlySet<string>;
  }
): { nodeIds: string[]; edgeIds: string[] } {
  const feedsTarget = new Set([block.targetNodeId]);
  const frontier = [block.targetNodeId];
  while (frontier.length > 0) {
    const nodeId = frontier.pop();
    for (const edge of canvas.edges) {
      if (edge.target === nodeId && !feedsTarget.has(edge.source)) {
        feedsTarget.add(edge.source);
        frontier.push(edge.source);
      }
    }
  }
  const edgesById = new Map(canvas.edges.map((edge) => [edge.id, edge]));
  const liveEdgeIds = block.edgeIds.filter((edgeId) => {
    const edge = edgesById.get(edgeId);
    return edge !== undefined && feedsTarget.has(edge.target);
  });
  const nodeIds = block.nodeIds.filter(
    (nodeId) =>
      sourceBlocksCascade(
        canvas.states[nodeId],
        canvas.runnerIds.has(nodeId)
      ) &&
      liveEdgeIds.some((edgeId) => edgesById.get(edgeId)?.source === nodeId)
  );
  const kept = new Set(nodeIds);
  const edgeIds = liveEdgeIds.filter((edgeId) => {
    const source = edgesById.get(edgeId)?.source;
    return source !== undefined && kept.has(source);
  });
  return { nodeIds, edgeIds };
}
