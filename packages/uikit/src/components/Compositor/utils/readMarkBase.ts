import {
  COMPOSITION_LIMITS,
  LINE_WIDTHS,
  PALETTE_COLORS,
} from "@/components/Compositor/constants";
import type { MarkBase } from "@/components/Compositor/types";

export function readMarkBase(
  value: Record<string, unknown>
): MarkBase | undefined {
  const { id, note, hidden, added } = value;
  const color = PALETTE_COLORS.find((name) => name === value.color);
  const lineWidth = LINE_WIDTHS.find((name) => name === value.lineWidth);
  if (
    typeof id !== "string" ||
    id === "" ||
    typeof note !== "string" ||
    note.length > COMPOSITION_LIMITS.textLength ||
    typeof hidden !== "boolean" ||
    color === undefined ||
    lineWidth === undefined
  ) {
    return undefined;
  }
  const base: MarkBase = { id, color, lineWidth, note, hidden };
  // Optional: a bad value is dropped, not a reason to lose the mark.
  return typeof added === "number" && Number.isSafeInteger(added) && added > 0
    ? { ...base, added }
    : base;
}
