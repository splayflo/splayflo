import { MOTION_EASE, MOTION_MS } from "@splayflo/uikit/motion";

/**
 * The `popover` pattern's exit for a plain element: opacity to 0 with the
 * `exit` ease, then `hidden`. Reduced motion hides it at once. An aborted
 * lifecycle cannot hide an element that has since been reused.
 */
export async function fadeOut(
  element: HTMLElement,
  reduced: boolean,
  signal?: AbortSignal
): Promise<void> {
  if (!reduced) {
    const animation = element.animate(
      [{ opacity: getComputedStyle(element).opacity }, { opacity: 0 }],
      {
        duration: MOTION_MS.popoverOut,
        easing: `cubic-bezier(${MOTION_EASE.exit.join(", ")})`,
        fill: "forwards",
      }
    );
    try {
      await animation.finished;
    } catch {
      // A canceled fade still ends hidden.
    }
  }
  if (!signal?.aborted) {
    element.hidden = true;
  }
}
