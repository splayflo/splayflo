import { nodeSize } from "@splayflo/flow";
import { placeMuseFallback } from "@splayflo/wire";
import type { Node, XYPosition } from "@xyflow/react";

export function placeReplaceCoalesce(
  replace: Node,
  size: { width: number; height: number },
  nodes: readonly Node[]
): XYPosition {
  return placeMuseFallback(
    replace.id,
    size,
    nodes.map((node) => ({
      id: node.id,
      parentId: node.parentId,
      ...node.position,
      ...nodeSize(node),
    }))
  );
}
