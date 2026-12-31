import type { Vec2 } from "@/components/NodeUI/SocketGravity/SocketGravity.types";
import { SOCKET_ZONE } from "./constants";
import type { ZoneTarget } from "./types";

/** Row midpoints partition selection, never the visible membrane. */
export function chooseSocketZone(
  pointer: Vec2,
  targets: readonly ZoneTarget[],
  previous: ZoneTarget | null
): ZoneTarget | null {
  let nearest: ZoneTarget | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  let held: ZoneTarget | null = null;
  let heldDistance = Number.POSITIVE_INFINITY;
  for (const target of targets) {
    let top = Number.NEGATIVE_INFINITY;
    let bottom = Number.POSITIVE_INFINITY;
    for (const sibling of targets) {
      if (
        sibling.nodeId !== target.nodeId ||
        sibling.home.x !== target.home.x
      ) {
        continue;
      }
      const mid = (sibling.home.y + target.home.y) / 2;
      if (sibling.home.y < target.home.y) {
        top = Math.max(top, mid);
      }
      if (sibling.home.y > target.home.y) {
        bottom = Math.min(bottom, mid);
      }
    }
    const distance = Math.hypot(
      pointer.x - target.home.x,
      pointer.y - target.home.y
    );
    if (
      pointer.y >= top &&
      pointer.y <= bottom &&
      distance <= SOCKET_ZONE.reach &&
      distance < nearestDistance
    ) {
      nearest = target;
      nearestDistance = distance;
    }
    if (
      target.nodeId === previous?.nodeId &&
      target.handleId === previous.handleId &&
      pointer.y >= top - SOCKET_ZONE.hold / 2 &&
      pointer.y <= bottom + SOCKET_ZONE.hold / 2 &&
      distance <= SOCKET_ZONE.reach + SOCKET_ZONE.hold
    ) {
      held = target;
      heldDistance = distance;
    }
  }
  return held &&
    (!nearest || nearestDistance + SOCKET_ZONE.switchMargin >= heldDistance)
    ? held
    : nearest;
}
