import * as React from "react";
import { KEYFRAME_DRAG_THRESHOLD_PX } from "@/components/NodeUI/CameraPathEditor/constants";
import {
  KEYFRAME_KEY_SHIFT_STEP_SECONDS,
  KEYFRAME_KEY_STEP_SECONDS,
} from "./constants";
import type { KeyframeStripItem } from "./types";

type Drag = {
  id: string;
  /** The pointer that holds the drag; any other is ignored until it ends. */
  pointerId: number;
  startX: number;
  startTime: number;
  moved: boolean;
};

export type KeyframeDrag = {
  /** The picture held by a pointer, from its press to its release. */
  heldId: string | null;
  /**
   * Spread on the track: it takes the press, captures the pointer, and
   * carries `data-dragging` while a picture is held, so the closed hand
   * shows wherever the pointer goes.
   */
  trackProps: {
    "data-dragging": "" | undefined;
    onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
  };
  /** The arrows step a focused picture 0.1 s, 1 s with Shift; one edit each. */
  onThumbKeyDown: (
    event: React.KeyboardEvent<Element>,
    item: KeyframeStripItem
  ) => void;
};

function clampTime(time: number): number {
  return Math.min(1, Math.max(0, time));
}

/**
 * Dragging the keyframe pictures along a track, on the card's strip and on
 * the popped timeline alike. The picture under the press (the nearest
 * `[data-keyframe-id]`) moves once the pointer passes the threshold, keeps
 * the offset it was grabbed at and stops at 0 and 1; many `onMove` per drag,
 * then one `onGestureEnd`, so the host makes one drag one undo step. Only a
 * primary pointer with the main button starts a drag, and only that pointer
 * moves or ends it. A track that unmounts mid-drag (the pop closing) ends the
 * gesture of a drag that moved. Disabled, nothing drags or steps, and a drag
 * under way when it turns disabled lets go and ends its gesture.
 */
export function useKeyframeDrag({
  items,
  durationSeconds,
  disabled = false,
  onMove,
  onGestureEnd,
}: {
  items: readonly KeyframeStripItem[];
  durationSeconds: number;
  disabled?: boolean;
  onMove: (id: string, time: number) => void;
  onGestureEnd: () => void;
}): KeyframeDrag {
  const drag = React.useRef<Drag | null>(null);
  const [heldId, setHeldId] = React.useState<string | null>(null);
  const gestureEnd = React.useRef(onGestureEnd);
  gestureEnd.current = onGestureEnd;
  // A track gone mid-drag (Escape, a run starting) gets no pointer up: the
  // drag that moved ends its gesture here, or the next drag would join its
  // undo step.
  React.useEffect(
    () => () => {
      const current = drag.current;
      drag.current = null;
      if (current?.moved) {
        gestureEnd.current();
      }
    },
    []
  );

  // Turned disabled mid-drag (a run starting, the tab turning reader): the
  // drag lets go now, and one that moved ends its gesture.
  React.useEffect(() => {
    if (!disabled) {
      return;
    }
    const current = drag.current;
    drag.current = null;
    setHeldId(null);
    if (current?.moved) {
      gestureEnd.current();
    }
  }, [disabled]);

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    // A mouse's left button or the first finger; a second finger or a
    // right-click never takes over, or starts, a drag.
    if (disabled || !event.isPrimary || event.button !== 0) {
      return;
    }
    const target = event.target;
    const grabbed =
      target instanceof Element
        ? target.closest("[data-keyframe-id]")?.getAttribute("data-keyframe-id")
        : undefined;
    const item = items.find((entry) => entry.id === grabbed);
    if (item === undefined) {
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      id: item.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startTime: item.time,
      moved: false,
    };
    setHeldId(item.id);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (disabled || current === null || event.pointerId !== current.pointerId) {
      return;
    }
    const offset = event.clientX - current.startX;
    if (!current.moved && Math.abs(offset) < KEYFRAME_DRAG_THRESHOLD_PX) {
      return;
    }
    const width = event.currentTarget.getBoundingClientRect().width;
    if (width <= 0) {
      return;
    }
    current.moved = true;
    onMove(current.id, clampTime(current.startTime + offset / width));
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (current === null || event.pointerId !== current.pointerId) {
      return;
    }
    drag.current = null;
    setHeldId(null);
    if (current.moved) {
      onGestureEnd();
    }
  };

  const onThumbKeyDown = (
    event: React.KeyboardEvent<Element>,
    item: KeyframeStripItem
  ) => {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (disabled || direction === 0 || durationSeconds <= 0) {
      return;
    }
    event.preventDefault();
    // React Flow's node wrapper would move the selected card on an arrow.
    event.stopPropagation();
    const step = event.shiftKey
      ? KEYFRAME_KEY_SHIFT_STEP_SECONDS
      : KEYFRAME_KEY_STEP_SECONDS;
    onMove(
      item.id,
      clampTime(item.time + (direction * step) / durationSeconds)
    );
    onGestureEnd();
  };

  return {
    heldId,
    trackProps: {
      "data-dragging": heldId === null ? undefined : "",
      onLostPointerCapture: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
    },
    onThumbKeyDown,
  };
}
