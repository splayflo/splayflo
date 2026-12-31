import type { Node } from "@xyflow/react";
import { nodeSize } from "@/utils/nodeSize/nodeSize";

export type FrameMemberNodeInput = Pick<
  Node,
  | "id"
  | "parentId"
  | "position"
  | "dragging"
  | "resizing"
  | "measured"
  | "width"
  | "height"
  | "initialWidth"
  | "initialHeight"
>;

/** One member's box, in the frame-relative coordinates a fit reads. */
export type FrameMemberBox = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type FrameMemberBoxes = {
  /** Sorted by id, so two readings compare position by position. */
  boxes: readonly FrameMemberBox[];
  /**
   * A member is mid-drag or mid-resize, so no box here has settled. React Flow
   * sets both flags itself — `dragging` through position changes, `resizing`
   * on every `NodeResizer` dimension change and false again in its `onEnd`.
   */
  busy: boolean;
};

/**
 * What a frame sees when it looks at its own children.
 *
 * The frame is the box around its members, so it has to follow them, and the
 * member count alone does not say when one grew. This is the whole reading the
 * frame's fit decision works from.
 */
export function frameMemberBoxes(
  nodes: Iterable<FrameMemberNodeInput>,
  frameId: string
): FrameMemberBoxes {
  const boxes: FrameMemberBox[] = [];
  let busy = false;

  for (const node of nodes) {
    if (node.parentId !== frameId) {
      continue;
    }
    if (node.dragging === true || node.resizing === true) {
      busy = true;
    }
    const size = nodeSize(node);
    boxes.push({
      id: node.id,
      x: node.position.x,
      y: node.position.y,
      width: size.width,
      height: size.height,
    });
  }

  // `nodeLookup` iterates in insertion order, which a paste or a delete
  // reshuffles. Sorting here is what lets two readings be compared by index.
  boxes.sort((a, b) => a.id.localeCompare(b.id));
  return { boxes, busy };
}
