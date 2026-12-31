import type { Node } from "@xyflow/react";

/**
 * Makes `node` a member of `frame`. React Flow stores a child's position
 * relative to its parent, so the absolute position is rebased here.
 *
 * Deliberately sets neither `extent` nor `expandParent`. `extent: "parent"`
 * clamps a child inside its parent on every update, which would make dragging a
 * member back out impossible; `expandParent` grows the frame around a member
 * dragged past its edge, which is the grow-on-drag model the design rejected.
 */
export function attachNodeToFrame(node: Node, frame: Node): Node {
  return {
    ...node,
    parentId: frame.id,
    position: {
      x: node.position.x - frame.position.x,
      y: node.position.y - frame.position.y,
    },
  };
}
