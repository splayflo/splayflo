import { GROUP_MEMBER_INSET_PX, GROUP_TITLE_BAND_PX } from "@splayflo/uikit";
import type { Node } from "@xyflow/react";
import { nodeSize } from "@/utils/nodeSize/nodeSize";

export type FrameFit = { frame: Node; members: Node[] };

/**
 * Sizes a frame to hug its members, seating each one at the standard insets.
 * Every edge moves both ways: a frame is the box around its members, so any
 * slack left behind by a member that moved or shrank is taken back in.
 *
 * Growing at the top or the left moves the frame's own origin, and member
 * positions are frame-relative, so every member shifts by the same amount to
 * stay where it is on the canvas.
 */
export function fitFrameToMembers(
  frame: Node,
  members: readonly Node[]
): FrameFit {
  if (members.length === 0) {
    return { frame, members: [] };
  }

  const box = nodeSize(frame);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const member of members) {
    const size = nodeSize(member);
    minX = Math.min(minX, member.position.x);
    minY = Math.min(minY, member.position.y);
    maxX = Math.max(maxX, member.position.x + size.width);
    maxY = Math.max(maxY, member.position.y + size.height);
  }

  const left = GROUP_MEMBER_INSET_PX - minX;
  const top = GROUP_TITLE_BAND_PX - minY;
  const right = maxX + GROUP_MEMBER_INSET_PX - box.width;
  const bottom = maxY + GROUP_MEMBER_INSET_PX - box.height;

  if (left === 0 && top === 0 && right === 0 && bottom === 0) {
    return { frame, members: [] };
  }

  const width = box.width + left + right;
  const height = box.height + top + bottom;

  return {
    frame: {
      ...frame,
      position: { x: frame.position.x - left, y: frame.position.y - top },
      width,
      height,
      // `measured` is React Flow's own read of the rendered box. Leaving a stale
      // one behind would make `nodeSize` keep reporting the old size until the
      // next measure pass, and the following fit would work from wrong numbers.
      measured: { width, height },
    },
    members:
      left === 0 && top === 0
        ? []
        : members.map((member) => ({
            ...member,
            position: {
              x: member.position.x + left,
              y: member.position.y + top,
            },
          })),
  };
}
