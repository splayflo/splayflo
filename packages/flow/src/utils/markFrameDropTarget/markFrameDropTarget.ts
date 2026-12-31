import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { frameOverlappingNode } from "@/utils/frameOverlappingNode/frameOverlappingNode";
import { getNodeKind } from "@/utils/getNodeKind";

/**
 * Flags the frame a drag would join on release, so it can light up while the
 * pointer is still down. Crossing a frame's edge is enough to join, and a
 * dragged card overlapping several things at once is ambiguous on screen —
 * without the highlight the user finds the rule by trial.
 *
 * Pass no dragged ids to clear the flag.
 *
 * The same array instance comes back when nothing changed: this runs on every
 * frame of a drag, and a fresh array would re-render the whole canvas 60 times
 * a second.
 */
export function markFrameDropTarget(
  nodes: Node[],
  draggedIds: readonly string[]
): Node[] {
  const targetId = dropTargetId(nodes, draggedIds);
  let changed = false;

  const out = nodes.map((node) => {
    if (getNodeKind(node) !== GROUP_KIND) {
      return node;
    }
    const active = node.id === targetId;
    if ((node.data.dropActive === true) === active) {
      return node;
    }
    changed = true;
    return { ...node, data: { ...node.data, dropActive: active } };
  });

  return changed ? out : nodes;
}

function dropTargetId(
  nodes: readonly Node[],
  draggedIds: readonly string[]
): string | null {
  const dragged = nodes.find((node) => draggedIds.includes(node.id));
  if (dragged === undefined || getNodeKind(dragged) === GROUP_KIND) {
    return null;
  }

  const parent =
    dragged.parentId === undefined
      ? undefined
      : nodes.find((node) => node.id === dragged.parentId);
  const absolute =
    parent === undefined ? dragged : detachNodeFromFrame(dragged, parent);
  const target = frameOverlappingNode(
    absolute,
    nodes.filter((node) => getNodeKind(node) === GROUP_KIND)
  );

  // A member already inside its own frame is not "about to join" it; lighting
  // the frame up for the whole of an internal drag is noise.
  return target === null || target.id === dragged.parentId ? null : target.id;
}
