import type { Node } from "@xyflow/react";
import { nodeSize } from "@/utils/nodeSize/nodeSize";

/**
 * The frame a node would join, given its absolute box.
 *
 * Any overlap is enough: crossing a frame's edge is the whole gesture, so a
 * node that is one pixel inside joins and the frame grows to seat it. Requiring
 * the node's centre instead made a card look plainly inside a group while the
 * canvas disagreed, with nothing on screen to explain the difference.
 *
 * Frames never auto-shrink, so two can overlap without nesting. The last
 * matching frame wins: React Flow draws the nodes array in order, so the last
 * one is the frame on top, which is the one the user is aiming at.
 */
export function frameOverlappingNode(
  node: Pick<Node, "position" | "measured" | "width" | "height">,
  frames: readonly Node[]
): Node | null {
  const box = nodeSize(node);
  let found: Node | null = null;

  for (const frame of frames) {
    const frameBox = nodeSize(frame);
    const overlaps =
      node.position.x < frame.position.x + frameBox.width &&
      node.position.x + box.width > frame.position.x &&
      node.position.y < frame.position.y + frameBox.height &&
      node.position.y + box.height > frame.position.y;
    if (overlaps) {
      found = frame;
    }
  }

  return found;
}
