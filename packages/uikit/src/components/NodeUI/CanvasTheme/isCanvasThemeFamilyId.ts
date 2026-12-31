import { CANVAS_THEMES } from "./constants";
import type { CanvasThemeFamilyId } from "./types";

export function isCanvasThemeFamilyId(
  value: unknown
): value is CanvasThemeFamilyId {
  return (
    typeof value === "string" &&
    CANVAS_THEMES.some((family) => family.familyId === value)
  );
}
