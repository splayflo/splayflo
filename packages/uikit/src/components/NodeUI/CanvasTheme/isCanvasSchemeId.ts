import { CANVAS_THEMES } from "./constants";

export function isCanvasSchemeId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    CANVAS_THEMES.some(
      (family) =>
        family.dark.schemeId === value || family.light.schemeId === value
    )
  );
}
