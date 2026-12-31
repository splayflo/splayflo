import type { Turn } from "./types";

/** A turn about the phone's own axes, read the way the screen sits: `h` sideways, `v` up and down. */
export function screenTurn(
  turn: { x: number; y: number },
  screenAngleDeg: number
): Turn {
  const angle = (screenAngleDeg * Math.PI) / 180;
  const aboutUp = turn.y * Math.cos(angle) + turn.x * Math.sin(angle);
  const aboutRight = turn.x * Math.cos(angle) - turn.y * Math.sin(angle);
  return { h: -aboutUp, v: aboutRight };
}
