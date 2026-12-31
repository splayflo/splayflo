import type { Handle, HandleType, InternalNode } from "@xyflow/react";

/**
 * A socket's measured seat on a node, found the way React Flow finds it for an
 * edge: by id, or the first seat of that side when the edge names none.
 * Undefined until React Flow has measured the node.
 */
export function findSeat(
  node: InternalNode | undefined,
  handleId: string | null | undefined,
  side: HandleType
): Handle | undefined {
  const seats = node?.internals.handleBounds?.[side];
  if (!seats) {
    return undefined;
  }
  return handleId ? seats.find((seat) => seat.id === handleId) : seats[0];
}
