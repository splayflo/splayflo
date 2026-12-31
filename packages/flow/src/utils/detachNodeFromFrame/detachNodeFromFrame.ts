import type { Node } from "@xyflow/react";

/**
 * Removes `node` from `frame`, restoring an absolute position.
 *
 * A drag that leaves one frame and enters another must call this first and
 * `attachNodeToFrame` second: until the detach runs, the node's position is
 * still relative to the frame it is leaving, and rebasing it against the new
 * frame would teleport it.
 */
export function detachNodeFromFrame(node: Node, frame: Node): Node {
  const { parentId: _parentId, ...rest } = node;
  return {
    ...rest,
    position: {
      x: node.position.x + frame.position.x,
      y: node.position.y + frame.position.y,
    },
  };
}
