import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { attachNodeToFrame } from "@/utils/attachNodeToFrame/attachNodeToFrame";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { frameOverlappingNode } from "@/utils/frameOverlappingNode/frameOverlappingNode";
import { getNodeKind } from "@/utils/getNodeKind";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { refitFrame } from "@/utils/refitFrame/refitFrame";

/** Settles group membership for each node released after a drag. */
export function resolveMembershipOnDrop(
  nodes: readonly Node[],
  draggedIds: readonly string[]
): Node[] {
  const dragged = new Set(draggedIds);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const frames = nodes.filter((node) => getNodeKind(node) === GROUP_KIND);

  const out = nodes.map((node) => {
    if (!dragged.has(node.id)) {
      return node;
    }
    if (getNodeKind(node) === GROUP_KIND) {
      return node;
    }

    const currentFrame =
      node.parentId === undefined ? undefined : byId.get(node.parentId);
    const absolute =
      currentFrame === undefined
        ? node
        : detachNodeFromFrame(node, currentFrame);
    const target = frameOverlappingNode(
      absolute,
      frames.filter((frame) => frame.id !== node.id)
    );

    return target === null ? absolute : attachNodeToFrame(absolute, target);
  });

  return orderParentsFirst(fitFrames(out));
}

/**
 * A node joins by crossing a frame's edge, so it usually lands hanging over
 * that edge, and the frame it left keeps a hole where it was. Every frame is
 * refitted around its settled members here, in the same write as the
 * membership change, so neither shows for a frame before `GroupNode` catches
 * up. The frame never moves mid-drag, so a member on its way out still has a
 * standing edge to cross.
 */
function fitFrames(nodes: Node[]): Node[] {
  let out = nodes;
  for (const node of nodes) {
    if (getNodeKind(node) === GROUP_KIND) {
      out = refitFrame(out, node.id);
    }
  }
  return out;
}
