import type { Node } from "@xyflow/react";

/** Default patch applier: shallow-merges the patch into `node.data`. */
export function mergeNodeDataPatch(
  node: Node,
  patch: Record<string, unknown>
): Node {
  return { ...node, data: { ...node.data, ...patch } };
}
