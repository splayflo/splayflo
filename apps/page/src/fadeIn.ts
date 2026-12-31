import { MOTION_EASE, MOTION_MS, MOTION_SCALE } from "@splayflo/uikit/motion";

/**
 * The `popover` pattern's enter for a plain element: shows it, then fades in
 * from `MOTION_SCALE.popover` with the `enter` ease. Reduced motion shows it
 * at once. The individual `scale` property leaves the element's own
 * `transform` (its centering) alone.
 */
export function fadeIn(element: HTMLElement, reduced: boolean): void {
  element.hidden = false;
  if (reduced) {
    return;
  }
  element.animate(
    [
      { opacity: 0, scale: String(MOTION_SCALE.popover) },
      { opacity: 1, scale: "1" },
    ],
    {
      duration: MOTION_MS.popoverIn,
      easing: `cubic-bezier(${MOTION_EASE.enter.join(", ")})`,
    }
  );
}
