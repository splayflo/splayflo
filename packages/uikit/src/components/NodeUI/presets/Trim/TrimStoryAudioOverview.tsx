import { type MotionValue, motion, useTransform } from "motion/react";
import { type PointerEvent, useRef, useState } from "react";
import { Slider } from "@/components/Slider";
import type { TrimRange, TrimViewport } from "./TrimStoryTimeline";
import { TrimStoryWaveform } from "./TrimStoryWaveform";

export function TrimStoryAudioOverview({
  decoded,
  disabled,
  duration,
  minimumWindow,
  playbackTime,
  playing,
  range,
  viewport,
  onChange,
}: {
  decoded: AudioBuffer | null;
  disabled: boolean;
  duration: number;
  minimumWindow: number;
  playbackTime: MotionValue<number>;
  playing: boolean;
  range: TrimRange;
  viewport: TrimViewport | null;
  onChange: (viewport: TrimViewport | null) => void;
}) {
  const playhead = useTransform(playbackTime, [0, duration], [0, 100]);
  const drag = useRef<{
    pointerId: number;
    from: number;
    x: number;
    width: number;
    span: number;
    original: TrimViewport | null;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const span = viewport
    ? viewport.to - viewport.from
    : Math.max(minimumWindow, duration / 2);

  function windowAt(from: number, length: number) {
    const left = Math.max(0, Math.min(duration - length, from));
    return { from: left, to: left + length };
  }

  function finish(target: HTMLSpanElement, cancel: boolean) {
    const held = drag.current;
    if (!held) {
      return;
    }
    drag.current = null;
    setDragging(false);
    if (cancel) {
      onChange(held.original);
    }
    if (target.hasPointerCapture(held.pointerId)) {
      target.releasePointerCapture(held.pointerId);
    }
  }

  function cancelPointer(event: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.pointerId === event.pointerId) {
      finish(event.currentTarget, true);
    }
  }

  const center = viewport ? (viewport.from + viewport.to) / 2 : duration / 2;
  return (
    <div data-dragging={dragging ? "" : undefined} data-trim-overview>
      <p className="text-meta text-muted-foreground">Full clip</p>
      <Slider
        aria-description="Click a position to zoom there, or drag the outlined window to pan. The purple range is the audio kept by the trim."
        aria-label="Waveform zoom position"
        className="[&_[data-slot=slider-thumb]_svg]:opacity-0"
        disabled={disabled || duration <= minimumWindow}
        formatValue={() =>
          viewport
            ? `Showing ${viewport.from.toFixed(3)} to ${viewport.to.toFixed(3)} seconds`
            : "Showing the full clip"
        }
        max={duration}
        onKeyDown={(event) => {
          if (event.key === "Escape" && drag.current) {
            event.stopPropagation();
            event.preventDefault();
            finish(event.currentTarget, true);
          }
        }}
        onLostPointerCapture={cancelPointer}
        onPointerCancel={cancelPointer}
        onPointerDown={(event) => {
          if (
            disabled ||
            drag.current ||
            !event.isPrimary ||
            event.button !== 0 ||
            duration <= minimumWindow
          ) {
            return;
          }
          const box = event.currentTarget
            .querySelector('[data-slot="slider-track"]')
            ?.getBoundingClientRect();
          if (!box || box.width <= 0) {
            return;
          }
          event.preventDefault();
          const time = ((event.clientX - box.left) * duration) / box.width;
          const inside =
            viewport && time >= viewport.from && time <= viewport.to;
          const next = inside ? viewport : windowAt(time - span / 2, span);
          event.currentTarget
            .querySelector<HTMLElement>('[data-slot="slider-thumb"]')
            ?.focus({ preventScroll: true, focusVisible: false });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointerId: event.pointerId,
            from: next.from,
            x: event.clientX,
            width: box.width,
            span,
            original: viewport,
          };
          setDragging(true);
          if (!inside) {
            onChange(next);
          }
        }}
        onPointerMove={(event) => {
          const held = drag.current;
          if (held?.pointerId === event.pointerId) {
            event.preventDefault();
            onChange(
              windowAt(
                held.from + ((event.clientX - held.x) * duration) / held.width,
                held.span
              )
            );
          }
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointerId === event.pointerId) {
            event.preventDefault();
            finish(event.currentTarget, false);
          }
        }}
        onValueChange={([value]) => {
          if (value !== undefined) {
            onChange(windowAt(value - span / 2, span));
          }
        }}
        step={Math.max(0.001, span / 20)}
        trackVisual={
          <span className="absolute inset-x-0 inset-y-1">
            <span className="absolute inset-x-0 inset-y-1 rounded-field bg-glass-inset-bg [clip-path:inset(0_round_var(--radius-field))]">
              <TrimStoryWaveform decoded={decoded} viewport={null} />
            </span>
            <svg
              aria-hidden
              className="absolute inset-0 size-full"
              preserveAspectRatio="none"
              viewBox="0 0 100 28"
            >
              <title>Kept audio and visible waveform window</title>
              <rect
                className="fill-primary/10 stroke-primary"
                data-trim-overview-selection
                height="18"
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
                width={(100 * (range[1] - range[0])) / duration}
                x={(100 * range[0]) / duration}
                y="5"
              />
              {viewport && (
                <rect
                  className="pointer-events-auto fill-transparent stroke-foreground/40"
                  data-draggable
                  data-trim-overview-window
                  height="26"
                  strokeDasharray="3 2"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  width={(100 * span) / duration}
                  x={(100 * viewport.from) / duration}
                  y="1"
                />
              )}
              {playing && (
                <motion.line
                  className="stroke-foreground"
                  data-trim-overview-playhead
                  strokeWidth="1.75"
                  vectorEffect="non-scaling-stroke"
                  x1={playhead}
                  x2={playhead}
                  y1="4"
                  y2="24"
                />
              )}
            </svg>
          </span>
        }
        value={[center]}
      />
    </div>
  );
}
