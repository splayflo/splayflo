import { CANVAS_THEMES } from "./constants";
import type {
  CanvasScheme,
  CanvasThemeFamilyId,
  CanvasThemeMode,
} from "./types";

export function resolveCanvasScheme(
  familyId: CanvasThemeFamilyId,
  mode: CanvasThemeMode
): CanvasScheme {
  const family = CANVAS_THEMES.find((entry) => entry.familyId === familyId);
  if (!family) {
    throw new Error(`Unknown canvas theme family: ${familyId}`);
  }
  return family[mode];
}
