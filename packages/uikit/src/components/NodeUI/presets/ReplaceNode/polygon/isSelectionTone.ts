import { SELECTION_COLORS, type SelectionTone } from "./selectionColors";
export function isSelectionTone(value: unknown): value is SelectionTone {
  return SELECTION_COLORS.some((color) => color.tone === value);
}
