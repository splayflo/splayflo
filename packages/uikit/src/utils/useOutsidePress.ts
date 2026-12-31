import * as React from "react";

export type OutsidePress = {
  /** Spread on the root of the layer. Marks presses inside its React tree. */
  onPointerDownCapture: () => void;
};

/**
 * Calls `onOutsidePress` for a press outside a layer's React tree, including
 * its portals (a menu opened from inside the layer counts as inside).
 *
 * Radix's own outside dismissal and a blur-based close both miss presses on
 * the canvas: the pane stops `mousedown`, which Radix reads as handled, and a
 * tap on iPad Safari does not move focus. A capture-phase `pointerdown` on the
 * document sees every press before anything can stop it.
 *
 * The document listener runs before React's own, so each press waits one task
 * for the layer's `onPointerDownCapture` to mark it as inside.
 */
export function useOutsidePress(
  enabled: boolean,
  onOutsidePress: (target: Node) => void
): OutsidePress {
  const pressRef = React.useRef<{ inside: boolean } | null>(null);
  const onOutsidePressRef = React.useRef(onOutsidePress);
  onOutsidePressRef.current = onOutsidePress;

  React.useEffect(() => {
    if (!enabled) {
      return;
    }
    // Each press decides on its own, so a second press never cancels the first.
    const timeoutIds = new Set<number>();
    const onPointerDown = (event: PointerEvent) => {
      const { target } = event;
      if (!(target instanceof Node)) {
        return;
      }
      const press = { inside: false };
      pressRef.current = press;
      const timeoutId = window.setTimeout(() => {
        timeoutIds.delete(timeoutId);
        if (!press.inside) {
          onOutsidePressRef.current(target);
        }
      }, 0);
      timeoutIds.add(timeoutId);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      for (const timeoutId of timeoutIds) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [enabled]);

  // Runs during the same dispatch as the document listener, so it marks the
  // press that listener just recorded.
  const onPointerDownCapture = React.useCallback(() => {
    if (pressRef.current) {
      pressRef.current.inside = true;
    }
  }, []);

  return { onPointerDownCapture };
}
