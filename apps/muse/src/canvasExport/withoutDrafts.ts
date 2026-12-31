import type { FlowCanvasSnapshot } from "@splayflo/flow";

/**
 * The snapshot with each node's `draft` left out: a chat's unsent message is
 * this device's, kept on the node as a local key, and never leaves it in an
 * export (chat panel curtain spec, "Unsent text").
 */
export function withoutDrafts(
  snapshot: FlowCanvasSnapshot
): FlowCanvasSnapshot {
  return {
    ...snapshot,
    nodes: snapshot.nodes.map((node) => {
      if (!("draft" in node.data)) {
        return node;
      }
      const { draft: _draft, ...data } = node.data;
      return { ...node, data };
    }),
  };
}
