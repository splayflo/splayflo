import { GROUP_MEMBER_INSET_PX, GROUP_TITLE_BAND_PX } from "@splayflo/uikit";
import type { Node } from "@xyflow/react";
import { nodeSize } from "@/utils/nodeSize/nodeSize";

/**
 * The box a new frame takes so the selection sits at the member inset, with
 * room above for the title band. Absolute coordinates: the caller has not
 * reparented anything yet.
 */
export function frameBoundsForSelection(nodes: readonly Node[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (nodes.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    const size = nodeSize(node);
    left = Math.min(left, node.position.x);
    top = Math.min(top, node.position.y);
    right = Math.max(right, node.position.x + size.width);
    bottom = Math.max(bottom, node.position.y + size.height);
  }

  return {
    x: left - GROUP_MEMBER_INSET_PX,
    y: top - GROUP_TITLE_BAND_PX,
    width: right - left + GROUP_MEMBER_INSET_PX * 2,
    height: bottom - top + GROUP_TITLE_BAND_PX + GROUP_MEMBER_INSET_PX,
  };
}
