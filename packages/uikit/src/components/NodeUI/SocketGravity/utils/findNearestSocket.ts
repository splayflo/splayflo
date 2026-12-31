import type { Vec2 } from "../SocketGravity.types";

export function findNearestSocket(
  cursor: Vec2,
  sockets: readonly { home: Vec2 }[]
): { index: number; distance: number } {
  let index = -1;
  let distance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < sockets.length; i++) {
    const s = sockets[i];
    if (!s) {
      continue;
    }
    const dx = cursor.x - s.home.x;
    const dy = cursor.y - s.home.y;
    const d = Math.hypot(dx, dy);
    if (d < distance) {
      distance = d;
      index = i;
    }
  }
  return { index, distance };
}
