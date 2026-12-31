import { SELECTION_COLORS, type SelectionTone } from "./selectionColors";
export function nextSelectionTone(
  used: readonly SelectionTone[]
): SelectionTone {
  let next: SelectionTone = "red";
  let fewest = Number.POSITIVE_INFINITY;
  for (const color of SELECTION_COLORS) {
    const count = used.filter((tone) => tone === color.tone).length;
    if (count < fewest) {
      next = color.tone;
      fewest = count;
    }
  }
  return next;
}
