import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { createGroupNodeState } from "@/nodes/group/createGroupNodeState";
import { attachNodeToFrame } from "@/utils/attachNodeToFrame/attachNodeToFrame";
import {
  canGroupSelection,
  type GroupRefusal,
} from "@/utils/canGroupSelection/canGroupSelection";
import { frameBoundsForSelection } from "@/utils/frameBoundsForSelection/frameBoundsForSelection";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";

/**
 * Wraps the named nodes in a new frame.
 *
 * Ids rather than selection because batch import knows exactly which nodes it
 * just created, and reading the canvas selection instead would sweep in
 * whatever the user happened to have highlighted.
 */
export function groupNodesByIds(
  nodes: readonly Node[],
  frameId: string,
  memberIds: readonly string[]
): { nodes: Node[]; refusal: GroupRefusal | null } {
  const memberSet = new Set(memberIds);
  const members = nodes.filter((node) => memberSet.has(node.id));
  const refusal = canGroupSelection(members);
  if (refusal !== null) {
    return { nodes: [...nodes], refusal };
  }

  const bounds = frameBoundsForSelection(members);
  const frame: Node = {
    id: frameId,
    type: GROUP_KIND,
    position: { x: bounds.x, y: bounds.y },
    width: bounds.width,
    height: bounds.height,
    data: createGroupNodeState(),
    selected: true,
  };

  const firstMemberIndex = nodes.findIndex((node) => memberSet.has(node.id));
  const out: Node[] = [];
  nodes.forEach((node, index) => {
    if (index === firstMemberIndex) {
      out.push(frame);
    }
    out.push(
      memberSet.has(node.id)
        ? { ...attachNodeToFrame(node, frame), selected: false }
        : node
    );
  });

  return { nodes: orderParentsFirst(out), refusal: null };
}
