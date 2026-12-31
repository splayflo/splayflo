import * as React from "react";
import { isDoubleTap } from "./isDoubleTap";
import type { Tap } from "./types";

/**
 * Double-tap on the pane, for touch what double-click is for a mouse.
 *
 * Touch never reaches the `dblclick` handler: browsers reserve the second tap
 * for double-tap zoom, and d3-zoom (under React Flow) detects the double-tap
 * itself and reroutes it only to `dblclick.zoom` — which React Flow removes
 * because we pass `zoomOnDoubleClick={false}`. So the taps are counted here.
 *
 * The listener is on the container in capture phase: d3-zoom calls
 * stopImmediatePropagation on the pointer events it handles, so a bubbling
 * listener above the pane never sees them.
 */
export function usePaneDoubleTap(
  containerRef: React.RefObject<HTMLDivElement | null>,
  onDoubleTap: (clientX: number, clientY: number) => void
): void {
  const handlerRef = React.useRef(onDoubleTap);
  handlerRef.current = onDoubleTap;

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let previous: Tap | null = null;

    const onPointerUp = (event: PointerEvent) => {
      if (
        event.pointerType === "mouse" ||
        !(
          event.target instanceof Element &&
          event.target.classList.contains("react-flow__pane")
        )
      ) {
        return;
      }
      const tap = {
        x: event.clientX,
        y: event.clientY,
        time: event.timeStamp,
      };
      if (isDoubleTap(previous, tap)) {
        previous = null;
        handlerRef.current(tap.x, tap.y);
        return;
      }
      previous = tap;
    };

    container.addEventListener("pointerup", onPointerUp, true);
    return () => container.removeEventListener("pointerup", onPointerUp, true);
  }, [containerRef]);
}
