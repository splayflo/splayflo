import { Expand, Shrink } from "@splayflo/uikit/icons";
import { ControlButton } from "@xyflow/react";
import { useFullscreen } from "./useFullscreen";

/**
 * Full screen on and off, in the zoom column beside Fit View. Absent where
 * the browser offers no full screen for a page, and in an app opened from the
 * Home Screen, which has no browser bars.
 */
export function FullscreenControl() {
  const { supported, active, toggle } = useFullscreen();
  if (!supported) {
    return null;
  }
  const label = active ? "Exit full screen" : "Enter full screen";
  return (
    <ControlButton
      aria-label={label}
      aria-pressed={active}
      onClick={toggle}
      title={label}
    >
      {active ? <Shrink /> : <Expand />}
    </ControlButton>
  );
}
