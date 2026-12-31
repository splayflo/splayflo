import * as React from "react";
import { classifyLongPressTarget } from "./classifyLongPressTarget";
import { LONG_PRESS_MS, LONG_PRESS_SLOP_PX } from "./constants";
import type { LongPress, LongPressTarget } from "./types";

type PendingPress = {
  target: LongPressTarget;
  pointerId: number;
  clientX: number;
  clientY: number;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Touch-and-hold on the pane, for a finger what Shift+drag is for a mouse — a
 * finger has no modifier keys. A pen is left alone: it cuts wires at once
 * (`useEdgeSlice`). A quick drag stays
 * a pan: the press becomes a long-press only after the finger rests for
 * `LONG_PRESS_MS` within `LONG_PRESS_SLOP_PX`. The consumer then owns the
 * finger through its own pointer listeners.
 *
 * d3-zoom pans on touch events, not pointer events, and it already has the
 * finger's touchstart. So while a long-press is active, the finger's
 * touchmoves are stopped at the container (capture phase) before they reach
 * it, and the canvas holds still under the marquee or cut line.
 */
export function useTouchLongPress(
  containerRef: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
  onLongPress: (press: LongPress) => void
): void {
  const handlerRef = React.useRef(onLongPress);
  handlerRef.current = onLongPress;

  React.useEffect(() => {
    const container = containerRef.current;
    if (!(container && enabled)) {
      return;
    }

    let pending: PendingPress | null = null;
    let activePointerId: number | null = null;
    let swallowClick = false;

    const cancelPending = () => {
      if (pending) {
        clearTimeout(pending.timer);
        pending = null;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      swallowClick = false;
      if (activePointerId !== null) {
        return;
      }
      if (pending) {
        // A second finger: the gesture is a pinch.
        cancelPending();
        return;
      }
      if (event.pointerType !== "touch" || !event.isPrimary) {
        return;
      }
      const target = classifyLongPressTarget(event.target);
      if (!target) {
        return;
      }
      const { pointerId, clientX, clientY } = event;
      pending = {
        target,
        pointerId,
        clientX,
        clientY,
        timer: setTimeout(() => {
          pending = null;
          activePointerId = pointerId;
          handlerRef.current({ ...target, pointerId, clientX, clientY });
        }, LONG_PRESS_MS),
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (
        pending &&
        event.pointerId === pending.pointerId &&
        Math.hypot(
          event.clientX - pending.clientX,
          event.clientY - pending.clientY
        ) > LONG_PRESS_SLOP_PX
      ) {
        cancelPending();
      }
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (pending && event.pointerId === pending.pointerId) {
        cancelPending();
      }
      if (event.pointerId === activePointerId) {
        activePointerId = null;
        swallowClick = true;
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (activePointerId === null) {
        return;
      }
      event.stopPropagation();
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    // Chrome turns a held finger into a `contextmenu` event, and its menu
    // would take the pointer away from the gesture.
    const onContextMenu = (event: Event) => {
      if (pending || activePointerId !== null) {
        event.preventDefault();
      }
    };

    // A lifted long-press can still produce a click, and a click on the pane
    // clears the selection the marquee just made.
    const onClick = (event: MouseEvent) => {
      if (!swallowClick) {
        return;
      }
      swallowClick = false;
      event.stopPropagation();
      event.preventDefault();
    };

    container.addEventListener("pointerdown", onPointerDown, true);
    container.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: false,
    });
    container.addEventListener("contextmenu", onContextMenu, true);
    container.addEventListener("click", onClick, true);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      cancelPending();
      container.removeEventListener("pointerdown", onPointerDown, true);
      container.removeEventListener("touchmove", onTouchMove, true);
      container.removeEventListener("contextmenu", onContextMenu, true);
      container.removeEventListener("click", onClick, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [containerRef, enabled]);
}
