import type { Vec2 } from "../SocketGravity.types";

/**
 * The share of `maxTravel` a caught socket covers exactly under the cursor.
 * The editor catches at most ~22 units from the socket's home, so a core of
 * two thirds (24 of 36) lands every catch under the cursor.
 */
const HOLD_CORE = 2 / 3;

/**
 * cursorVec = (cursor - socketHome). The offset of a caught socket: exactly
 * under the cursor near home, then stretching behind it and never passing
 * `maxTravel`, so pulling further reads as tension before the tear-off. The
 * two parts meet with the same slope, so the socket never jerks at the seam.
 */
export function computeHold(cursorVec: Vec2, maxTravel: number): Vec2 {
  const len = Math.hypot(cursorVec.x, cursorVec.y);
  if (len === 0) {
    return { x: 0, y: 0 };
  }
  const core = maxTravel * HOLD_CORE;
  const give = maxTravel - core;
  const reach =
    len <= core ? len : core + give * Math.tanh((len - core) / give);
  return { x: (cursorVec.x / len) * reach, y: (cursorVec.y / len) * reach };
}
