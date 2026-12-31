import { Position } from "@xyflow/react";
import type { Point } from "@/utils/bezier";

/**
 * Moves a wire end from the rim of a socket's seat to its centre.
 *
 * React Flow hands a curved edge the seat's outer rim on the side the socket
 * faces. The seat is wider than the socket art, so a wire ending there stopped
 * short of the socket with a visible gap, while an orthogonal route runs into
 * the centre (`handleCentre`). An unmeasured seat keeps the rim.
 */
export function seatCentre(
  rim: Point,
  position: Position,
  seat: { width: number; height: number } | undefined
): Point {
  if (seat === undefined) {
    return rim;
  }
  switch (position) {
    case Position.Left:
      return { x: rim.x + seat.width / 2, y: rim.y };
    case Position.Right:
      return { x: rim.x - seat.width / 2, y: rim.y };
    case Position.Top:
      return { x: rim.x, y: rim.y + seat.height / 2 };
    case Position.Bottom:
      return { x: rim.x, y: rim.y - seat.height / 2 };
    default:
      return rim;
  }
}
