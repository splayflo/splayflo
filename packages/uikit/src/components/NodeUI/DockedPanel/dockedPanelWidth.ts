import { persistentAtom } from "@nanostores/persistent";
import { clampDockedPanelWidth } from "./clampDockedPanelWidth";
import { DOCKED_PANEL_DEFAULT_WIDTH_PX } from "./constants";

/**
 * How wide the docked panel is, per browser. Stale or hand-edited storage is
 * clamped on the way in, and a value written is stored clamped.
 */
export const dockedPanelWidth = persistentAtom<number>(
  "docked-panel-width",
  DOCKED_PANEL_DEFAULT_WIDTH_PX,
  {
    encode: (value) => String(clampDockedPanelWidth(value)),
    decode: (stored) => clampDockedPanelWidth(Number(stored)),
  }
);
