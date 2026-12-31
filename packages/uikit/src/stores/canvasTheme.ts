import { persistentAtom } from "@nanostores/persistent";
import { isCanvasThemeFamilyId } from "@/components/NodeUI/CanvasTheme/isCanvasThemeFamilyId";
import type { CanvasThemeFamilyId } from "@/components/NodeUI/CanvasTheme/types";

/** Persisted canvas theme *family*; dark/light mode derives from the app theme. */
export const canvasThemeStore = persistentAtom<CanvasThemeFamilyId>(
  "canvas-theme",
  "schematic"
);

/** Validated read — stale/hand-edited storage can never reach a class join. */
export function getCanvasThemeFamily(): CanvasThemeFamilyId {
  const value: unknown = canvasThemeStore.get();
  return isCanvasThemeFamilyId(value) ? value : "schematic";
}
