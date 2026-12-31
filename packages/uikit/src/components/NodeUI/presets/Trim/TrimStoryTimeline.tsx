import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { Slider } from "@/components/Slider";
import { cn } from "@/utils/cn";

export type TrimRange = [number, number];
export type TrimEdge = 0 | 1;
export type TrimViewport = {
  from: number;
  to: number;
};
type Drag = {
  pointerId: number;
  original: TrimRange;
  scale: number;
  x: number;
  delta: number;
};

export function TrimStoryTimeline({
  disabled,
  duration,
  range,
  showRuler = false,
  step,
  viewport,
  visual,
  onChange,
}: {
  disabled: boolean;
  duration: number;
  range: TrimRange;
  showRuler?: boolean;
  step: number;
  viewport?: TrimViewport | null;
  visual: ReactNode;
  onChange: (range: TrimRange, edge: TrimEdge) => void;
}) {
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const [start, end] = range;
  const from = viewport?.from ?? 0;
  const to = viewport?.to ?? duration;
  const span = to - from;
  const digits = step === 0.001 ? 3 : 2;
  const position = (seconds: number) =>
    Math.max(0, Math.min(100, ((seconds - from) / span) * 100));
  const left = position(start);
  const right = position(end);
  const canMove = !disabled && right > left && duration - (end - start) >= step;
  const edges = ([0, 1] satisfies TrimEdge[]).filter(
    (edge) => range[edge] >= from && range[edge] <= to
  );
  const values = edges.map((edge) => range[edge]);

  function moveRange(original: TrimRange, offset: number) {
    const length = original[1] - original[0];
    const delta = Math.min(
      duration - original[1],
      Math.max(
        -original[0],
        Number((Math.round(offset / step) * step).toFixed(digits))
      )
    );
    const nextStart = original[0] + delta;
    const nextEnd = nextStart + length;
    if (range[0] !== nextStart || range[1] !== nextEnd) {
      onChange([nextStart, nextEnd], 0);
    }
  }

  function beginMove(event: PointerEvent<HTMLSpanElement>) {
    if (
      !(event.isPrimary && event.target instanceof Element) ||
      event.button !== 0
    ) {
      return;
    }
    const box = event.currentTarget
      .querySelector('[data-slot="slider-track"]')
      ?.getBoundingClientRect();
    const width = box?.width ?? 0;
    const x = event.clientX - (box?.left ?? 0);
    const leftX = (left * width) / 100;
    const rightX = (right * width) / 100;
    const inset = Math.min(9, (rightX - leftX) / 3);
    // The middle stays draggable when the shared thumbs' hit areas overlap.
    const inside = x >= leftX + inset && x <= rightX - inset;
    const shouldMove = canMove && width > 0 && inside;
    if (!shouldMove && event.target.closest('[data-slot="slider-thumb"]')) {
      return;
    }
    // The strip only responds to trim gestures. A bare press never moves an edge.
    event.preventDefault();
    if (!shouldMove) {
      return;
    }
    event.currentTarget
      .querySelector<HTMLElement>('[data-slot="slider-thumb"]')
      ?.focus({ preventScroll: true, focusVisible: false });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      original: range,
      scale: span / width,
      x: event.clientX,
      delta: 0,
    };
    setDragging(true);
  }

  function endMove(target: HTMLSpanElement, cancel: boolean) {
    const active = drag.current;
    if (!active) {
      return;
    }
    drag.current = null;
    setDragging(false);
    if (
      cancel &&
      (range[0] !== active.original[0] || range[1] !== active.original[1])
    ) {
      onChange(active.original, 0);
    }
    if (target.hasPointerCapture(active.pointerId)) {
      target.releasePointerCapture(active.pointerId);
    }
  }

  function cancelPointer(event: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.pointerId === event.pointerId) {
      endMove(event.currentTarget, true);
    }
  }

  return (
    <div
      className="min-h-12"
      data-dragging={dragging ? "" : undefined}
      data-trim-timeline
    >
      <Slider
        aria-description={
          canMove ? "Alt plus Left or Right moves both boundaries." : undefined
        }
        aria-label={
          edges.length === 1
            ? edges[0] === 0
              ? "Trim start"
              : "Trim end"
            : "Trim boundaries"
        }
        className={
          showRuler
            ? "min-h-14 [&_[data-slot=parameter-slider-scale]]:translate-y-2"
            : undefined
        }
        dir="ltr"
        disabled={disabled}
        formatValue={(value) =>
          `${value === start ? "Start" : "End"} ${value.toFixed(digits)} seconds`
        }
        handle="grip"
        max={to}
        min={from}
        minStepsBetweenThumbs={1}
        onKeyDown={(event) => {
          if (drag.current && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            endMove(event.currentTarget, true);
          } else if (
            canMove &&
            event.altKey &&
            (event.key === "ArrowLeft" || event.key === "ArrowRight")
          ) {
            event.preventDefault();
            event.stopPropagation();
            const increment = step * (event.shiftKey ? 10 : 1);
            moveRange(
              range,
              event.key === "ArrowRight" ? increment : -increment
            );
          }
        }}
        onLostPointerCapture={cancelPointer}
        onPointerCancel={cancelPointer}
        onPointerDown={beginMove}
        onPointerMove={(event) => {
          const active = drag.current;
          if (active?.pointerId !== event.pointerId) {
            return;
          }
          event.preventDefault();
          const speed = event.shiftKey ? 0.1 : 1;
          active.delta += (event.clientX - active.x) * active.scale * speed;
          active.x = event.clientX;
          moveRange(active.original, active.delta);
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointerId === event.pointerId) {
            event.preventDefault();
            endMove(event.currentTarget, false);
          }
        }}
        onValueChange={([first, second]) => {
          if (first === undefined) {
            return;
          }
          if (edges.length === 1 && edges[0] === 0) {
            onChange([Math.min(first, end - step), end], 0);
          } else if (edges.length === 1 && edges[0] === 1) {
            onChange([start, Math.max(first, start + step)], 1);
          } else if (second !== undefined) {
            onChange([first, second], first !== start ? 0 : 1);
          }
        }}
        scale={
          showRuler
            ? {
                mode: "ends",
                formatLabel: (value) => `${value.toFixed(digits)}s`,
              }
            : false
        }
        showIndex
        step={step}
        trackVisual={
          <span className="absolute inset-0 rounded-field bg-glass-inset-bg [clip-path:inset(0_round_var(--radius-field))]">
            {visual}
            <svg
              aria-hidden
              className="absolute inset-0 size-full"
              preserveAspectRatio="none"
              viewBox="0 0 100 36"
            >
              <title>Kept range</title>
              <rect className="fill-background/70" height="36" width={left} />
              <rect
                className="fill-background/70"
                height="36"
                width={100 - right}
                x={right}
              />
              <rect
                className={cn(
                  "fill-primary/10 stroke-primary",
                  canMove &&
                    "pointer-events-auto transition-colors hover:fill-primary/20"
                )}
                data-draggable={canMove ? "" : undefined}
                data-trim-selection={canMove ? "" : undefined}
                height="34"
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
                width={right - left}
                x={left}
                y="1"
              />
            </svg>
          </span>
        }
        value={values}
      />
    </div>
  );
}
