import type { Handle, HandleType, InternalNode } from "@xyflow/react";
import type { SnapCandidate } from "@/components/NodeUI/SocketGravity/SocketGravity.types";
import type { Point } from "@/utils/bezier";
import { findSeat } from "./findSeat";
import { handleCentre } from "./handleCentre";

export type PreviewSocket = {
  nodeId: string;
  handleId: string | null;
  /** The seat's centre in flow coordinates, where the settled edge ends. */
  point: Point;
};

/**
 * The socket a dragged wire settles on, picked the way a release picks the
 * socket it joins: React Flow's valid socket under the pointer first, since
 * its own `onConnect` joins that one, else the socket gravity has caught,
 * which the editor's `onConnectEnd` joins. Undefined while neither holds, or
 * before React Flow has measured the node.
 */
export function previewSocket(input: {
  /** React Flow's verdict on `toHandle`; only a valid one is joined. */
  isValid: boolean;
  /** React Flow's socket under the pointer, whatever its validity. */
  toHandle: Handle | null;
  caught: SnapCandidate;
  /** The side a socket has to be on to join this drag. */
  joinSide: HandleType;
  nodeOf: (nodeId: string) => InternalNode | undefined;
}): PreviewSocket | undefined {
  const pick =
    input.isValid && input.toHandle
      ? {
          nodeId: input.toHandle.nodeId,
          handleId: input.toHandle.id ?? null,
          side: input.toHandle.type,
        }
      : input.caught
        ? { ...input.caught, side: input.joinSide }
        : undefined;
  if (!pick) {
    return undefined;
  }
  const node = input.nodeOf(pick.nodeId);
  // `toHandle` carries React Flow's absolute rim point, not the seat, so the
  // seat is always looked up on the node.
  const seat = findSeat(node, pick.handleId, pick.side);
  if (!(node && seat)) {
    return undefined;
  }
  return {
    nodeId: node.id,
    handleId: seat.id ?? null,
    point: handleCentre(node.internals.positionAbsolute, seat),
  };
}
