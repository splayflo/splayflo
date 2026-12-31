import type { Point } from "@/utils/bezier";

type HandleBox = { x: number; y: number; width: number; height: number };

/**
 * The centre of a socket in flow coordinates.
 *
 * `handleBounds` gives the seat's TOP-LEFT, so the half-extent is not optional:
 * omitting it puts every stub 17px off its socket, on every wire, and the result
 * reads as a routing bug rather than an arithmetic one. This mirrors the formula
 * `useGravity` already uses.
 */
export function handleCentre(abs: Point, handle: HandleBox): Point {
  return {
    x: abs.x + handle.x + handle.width / 2,
    y: abs.y + handle.y + handle.height / 2,
  };
}
