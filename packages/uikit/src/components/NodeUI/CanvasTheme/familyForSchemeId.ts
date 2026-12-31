import { CANVAS_THEMES } from "./constants";
import type { CanvasThemeFamilyId } from "./types";

export function familyForSchemeId(
  schemeId: string
): CanvasThemeFamilyId | null {
  const family = CANVAS_THEMES.find(
    (entry) =>
      entry.dark.schemeId === schemeId || entry.light.schemeId === schemeId
  );
  return family ? family.familyId : null;
}
