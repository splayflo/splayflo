import type { Vec2 } from "../SocketGravity.types";

/** cursorVec = (cursor - socketHome). Returns node drift offset toward the cursor. */
export function computeDrift(
  cursorVec: Vec2,
  pull: number,
  maxTravel: number
): Vec2 {
  const len = Math.hypot(cursorVec.x, cursorVec.y);
  if (len === 0 || pull === 0) {
    return { x: 0, y: 0 };
  }
  // Reach grows with pull and never exceeds the cursor distance. Once the
  // pull-scaled travel covers the remaining gap, the handle sits exactly under
  // the cursor (capture) instead of retreating home as the cursor closes in.
  const reach = Math.min(len, maxTravel * pull);
  return { x: (cursorVec.x / len) * reach, y: (cursorVec.y / len) * reach };
}
