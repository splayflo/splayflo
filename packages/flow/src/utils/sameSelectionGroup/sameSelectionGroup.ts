import type { SelectionGroup } from "@/utils/selectSelectionGroup/selectSelectionGroup";

/**
 * Structural equality for the overlay's store selector. The selector builds a
 * new object on every store change; without this the overlay would render on
 * every change anywhere on the canvas.
 */
export function sameSelectionGroup(
  a: SelectionGroup | null,
  b: SelectionGroup | null
): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.hasOutput === b.hasOutput &&
    a.memberIds.length === b.memberIds.length &&
    a.memberIds.every((id, index) => id === b.memberIds[index])
  );
}
