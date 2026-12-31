import * as React from "react";
import type {
  CompositionPoint,
  StageView,
} from "@/components/Compositor/types";
import { pinchView } from "@/components/Compositor/utils/pinchView";

type PinchStart = { view: StageView; a: CompositionPoint; b: CompositionPoint };

type StageTouchProps = {
  boxRef: React.RefObject<HTMLElement | null>;
  view: StageView;
  onViewChange: (view: StageView) => void;
  /** Two fingers are down: cancel whatever the first finger started. */
  onPinchStart: () => void;
};

/**
 * Two-finger pinch and pan, tracked in the capture phase on the stage's box,
 * before Konva sees the events. While a pinch lasts, every pointer AND touch
 * event is stopped there: Konva starts and runs node drags from native touch
 * events, so stopping the pointer events alone would let a pinch that began
 * on a layer drag it.
 */
export function useStageTouch({
  boxRef,
  view,
  onViewChange,
  onPinchStart,
}: StageTouchProps) {
  const pointers = React.useRef(new Map<number, CompositionPoint>());
  const pinch = React.useRef<PinchStart | null>(null);

  const pointOf = (event: React.PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    return box
      ? { x: event.clientX - box.left, y: event.clientY - box.top }
      : undefined;
  };

  const swallowWhilePinching = (event: React.SyntheticEvent) => {
    if (pinch.current) {
      event.stopPropagation();
    }
  };

  const onPointerDownCapture = (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    const point = pointOf(event);
    if (point) {
      pointers.current.set(event.pointerId, point);
    }
    if (pointers.current.size === 2 && !pinch.current) {
      onPinchStart();
      const [a, b] = [...pointers.current.values()];
      if (a && b) {
        pinch.current = { view, a, b };
      }
    }
    swallowWhilePinching(event);
  };

  const onPointerMoveCapture = (event: React.PointerEvent) => {
    if (
      event.pointerType !== "touch" ||
      !pointers.current.has(event.pointerId)
    ) {
      return;
    }
    const point = pointOf(event);
    if (point) {
      pointers.current.set(event.pointerId, point);
    }
    const start = pinch.current;
    if (start) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) {
        onViewChange(pinchView(start.view, start.a, start.b, a, b));
      }
      event.stopPropagation();
    }
  };

  const onPointerEndCapture = (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    pointers.current.delete(event.pointerId);
    if (pinch.current) {
      event.stopPropagation();
      // Stay in the pinch until every finger is up, so the last one never draws.
      if (pointers.current.size === 0) {
        pinch.current = null;
      }
    }
  };

  return {
    onPointerDownCapture,
    onPointerMoveCapture,
    onPointerUpCapture: onPointerEndCapture,
    onPointerCancelCapture: onPointerEndCapture,
    onTouchStartCapture: swallowWhilePinching,
    onTouchMoveCapture: swallowWhilePinching,
    onTouchEndCapture: swallowWhilePinching,
    onTouchCancelCapture: swallowWhilePinching,
  };
}
