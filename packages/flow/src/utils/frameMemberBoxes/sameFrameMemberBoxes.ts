import type { FrameMemberBoxes } from "./frameMemberBoxes";
import { sameFrameMemberIds } from "./sameFrameMemberIds";

/**
 * Equality for the frame's subscription to its members.
 *
 * Two readings taken mid-gesture count as one reading as long as the same
 * members are there. The boxes move under the pointer, nothing may act on them
 * until they stop, and reporting every intermediate box would re-render the
 * frame on every animation frame of every member drag on the canvas.
 * Membership still comes through, so the band's member count stays honest
 * while something else is being dragged.
 */
export function sameFrameMemberBoxes(
  a: FrameMemberBoxes,
  b: FrameMemberBoxes
): boolean {
  if (a.busy !== b.busy) {
    return false;
  }
  if (!sameFrameMemberIds(a.boxes, b.boxes)) {
    return false;
  }
  if (a.busy) {
    return true;
  }
  return a.boxes.every((box, index) => {
    const other = b.boxes[index];
    return (
      other !== undefined &&
      box.x === other.x &&
      box.y === other.y &&
      box.width === other.width &&
      box.height === other.height
    );
  });
}
