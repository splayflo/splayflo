import type { FrameMemberBox } from "./frameMemberBoxes";

/**
 * Whether two readings hold the same members. Both are sorted by id, so this
 * is a straight walk.
 *
 * Length alone is not enough: one member leaving while another joins in the
 * same commit keeps the count and changes the membership, and a frame that
 * keeps the footprint of a node no longer in it is just a hole.
 */
export function sameFrameMemberIds(
  a: readonly FrameMemberBox[],
  b: readonly FrameMemberBox[]
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((box, index) => box.id === b[index]?.id);
}
