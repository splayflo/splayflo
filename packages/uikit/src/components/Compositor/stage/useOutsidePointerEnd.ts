import * as React from "react";

/**
 * Calls `onEnd` for a pointer release or cancel that lands outside the stage's
 * box. Mouse and pen pointers are not captured by the stage, so a draw or pan
 * released over a panel (or outside the window) never reaches Konva's own
 * pointerup; without this the gesture would never end.
 */
export function useOutsidePointerEnd(
  boxRef: React.RefObject<HTMLElement | null>,
  onEnd: () => void
) {
  const latest = React.useRef(onEnd);
  latest.current = onEnd;

  React.useEffect(() => {
    const end = (event: Event) => {
      const box = boxRef.current;
      if (box && event.target instanceof Node && box.contains(event.target)) {
        return;
      }
      latest.current();
    };
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
    return () => {
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
    };
  }, [boxRef]);
}
