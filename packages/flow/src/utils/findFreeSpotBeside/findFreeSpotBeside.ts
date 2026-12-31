import type { Node } from "@xyflow/react";
import { nodeSize } from "@/utils/nodeSize/nodeSize";

/** The space between the anchor and the spot, and between the steps down. */
const GAP_PX = 48;

type Box = { x: number; y: number; width: number; height: number };

function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/**
 * Where a node of `size` goes right of `anchor` (gap 48), stepping down by
 * its height plus the gap until it overlaps no top-level node. A node inside
 * a frame is ignored: its frame stands for it.
 */
export function findFreeSpotBeside(
  anchor: Box,
  size: { width: number; height: number },
  nodes: readonly Node[]
): { x: number; y: number } {
  const boxes = nodes
    .filter((node) => node.parentId === undefined)
    .map((node) => ({ ...node.position, ...nodeSize(node) }));
  return freeSpotBesideBoxes(anchor, size, boxes);
}
export function freeSpotBesideBoxes(
  anchor: Box,
  size: Pick<Box, "width" | "height">,
  boxes: readonly Box[]
) {
  const spot = { x: anchor.x + anchor.width + GAP_PX, y: anchor.y, ...size };
  for (;;) {
    const blocker = boxes.find((box) => overlaps(spot, box));
    if (blocker === undefined) {
      return { x: spot.x, y: spot.y };
    }
    spot.y += size.height + GAP_PX;
  }
}
