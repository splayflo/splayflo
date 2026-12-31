import type * as React from "react";
import { useRef } from "react";
import type { ParallaxPoint } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { TwoFingerInput } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";

type TwoFingers = {
  ids: readonly [number, number];
  /** Where the two fingers landed, in screen pixels. */
  a: ParallaxPoint;
  b: ParallaxPoint;
  box: { width: number; height: number };
  last: { scale: number; pan: ParallaxPoint };
};

const midpoint = (a: ParallaxPoint, b: ParallaxPoint) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/**
 * Two-finger touch on the picture, tracked in the capture phase on the
 * element that spreads these handlers, as the Compositor's stage does
 * (`useStageTouch`), and measured against `boxRef`. A second finger starts
 * the gesture; from then until the last finger lifts, every pointer event of
 * those fingers is stopped there, so the picture's own handlers never drag
 * with the first finger. Reports the scale and pan since the second finger
 * landed, in screen pixels over the box; a mouse or pen is never a finger.
 */
export function useSceneTouch({
  boxRef,
  onTwoFinger,
}: {
  boxRef: React.RefObject<HTMLElement | null>;
  onTwoFinger: (input: TwoFingerInput) => void;
}) {
  const fingers = useRef(new Map<number, ParallaxPoint>());
  const gesture = useRef<TwoFingers | null>(null);

  const onPointerDownCapture = (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    fingers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const rect = boxRef.current?.getBoundingClientRect();
    if (
      fingers.current.size === 2 &&
      !gesture.current &&
      rect &&
      rect.width > 0 &&
      rect.height > 0
    ) {
      const [first, second] = [...fingers.current.entries()];
      if (first && second) {
        const box = { width: rect.width, height: rect.height };
        gesture.current = {
          ids: [first[0], second[0]],
          a: first[1],
          b: second[1],
          box,
          last: { scale: 1, pan: { x: 0, y: 0 } },
        };
        const middle = midpoint(first[1], second[1]);
        onTwoFinger({
          scale: 1,
          pan: { x: 0, y: 0 },
          box,
          phase: "start",
          point: {
            x: (middle.x - rect.left) / rect.width,
            y: (middle.y - rect.top) / rect.height,
          },
        });
      }
    }
    if (gesture.current) {
      event.stopPropagation();
    }
  };

  const onPointerMoveCapture = (event: React.PointerEvent) => {
    if (
      event.pointerType !== "touch" ||
      !fingers.current.has(event.pointerId)
    ) {
      return;
    }
    fingers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const current = gesture.current;
    if (!current) {
      return;
    }
    event.stopPropagation();
    const a = fingers.current.get(current.ids[0]);
    const b = fingers.current.get(current.ids[1]);
    if (!(a && b)) {
      // One of the two has lifted: hold still until the other does.
      return;
    }
    const from = Math.hypot(
      current.b.x - current.a.x,
      current.b.y - current.a.y
    );
    const to = Math.hypot(b.x - a.x, b.y - a.y);
    const before = midpoint(current.a, current.b);
    const after = midpoint(a, b);
    current.last = {
      scale: from > 0 ? to / from : 1,
      pan: { x: after.x - before.x, y: after.y - before.y },
    };
    onTwoFinger({ ...current.last, box: current.box, phase: "move" });
  };

  const onPointerEndCapture = (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    fingers.current.delete(event.pointerId);
    const current = gesture.current;
    if (!current) {
      return;
    }
    event.stopPropagation();
    // The gesture lasts until every finger is up, so the last one never drags.
    if (fingers.current.size === 0) {
      gesture.current = null;
      onTwoFinger({ ...current.last, box: current.box, phase: "end" });
    }
  };

  return {
    onPointerDownCapture,
    onPointerMoveCapture,
    onPointerUpCapture: onPointerEndCapture,
    onPointerCancelCapture: onPointerEndCapture,
  };
}
