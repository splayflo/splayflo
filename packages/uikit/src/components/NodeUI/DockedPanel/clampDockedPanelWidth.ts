import {
  DOCKED_PANEL_DEFAULT_WIDTH_PX,
  DOCKED_PANEL_MAX_WIDTH_PX,
  DOCKED_PANEL_MIN_WIDTH_PX,
} from "./constants";

/** The width held between the limits; a value that is not a number is the default. */
export function clampDockedPanelWidth(width: number): number {
  if (Number.isNaN(width)) {
    return DOCKED_PANEL_DEFAULT_WIDTH_PX;
  }
  return Math.min(
    DOCKED_PANEL_MAX_WIDTH_PX,
    Math.max(DOCKED_PANEL_MIN_WIDTH_PX, width)
  );
}
