import { GROUP_SOCKET_RIM_OFFSET_PX } from "./NodeFrame.tokens";

/** The group socket's centre in flow coordinates, for a box in flow coordinates. */
export function groupSocketPoint(box: {
  x: number;
  y: number;
  width: number;
  height: number;
}): { x: number; y: number } {
  return {
    x: box.x + box.width - GROUP_SOCKET_RIM_OFFSET_PX,
    y: box.y + box.height / 2,
  };
}
