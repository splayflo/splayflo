import {
  type Dispatch,
  type PointerEvent,
  type SetStateAction,
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";
import { IconButton } from "@/components/Button";
import { ZoomIn, ZoomOut } from "@/icons";
import type { AudioRange, AudioWaveformView } from "./types";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;
const WAVE_HEIGHT = 56;

export function AudioRangeWaveform({
  duration,
  peaks,
  range,
  time,
  windowLength,
  onStartChange,
  view,
  onViewChange,
}: {
  duration: number;
  peaks: readonly number[];
  range: AudioRange;
  time: number;
  windowLength: number;
  onStartChange: (start: number) => void;
  view: AudioWaveformView;
  onViewChange: Dispatch<SetStateAction<AudioWaveformView>>;
}) {
  const clipId = useId();
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    clientX: number;
    start: number;
    secondsPerPixel: number;
  } | null>(null);
  const lastStart = Math.max(0, duration - windowLength);
  const visibleLength = windowLength / view.zoom;
  const visibleStart =
    range.start + view.anchor * (windowLength - visibleLength);
  const toBin = (at: number) => (at / duration) * peaks.length;
  const viewStart = toBin(visibleStart);
  const viewWidth = toBin(visibleLength);
  const first = Math.max(0, Math.floor(viewStart));
  const last = Math.min(peaks.length, Math.ceil(viewStart + viewWidth));
  const waveform = useMemo(
    () =>
      peaks
        .slice(first, last)
        .map((peak, i) => {
          const half = Math.max(1, peak * (WAVE_HEIGHT / 2 - 4));
          return `M${first + i + 0.5} ${WAVE_HEIGHT / 2 - half}v${2 * half}`;
        })
        .join(" "),
    [first, last, peaks]
  );
  const playhead = toBin(time);

  useEffect(() => {
    const element = surface.current;
    if (!element) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.shiftKey)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const bounds = element.getBoundingClientRect();
      const pointer = Math.max(
        0,
        Math.min(1, (event.clientX - bounds.left) / bounds.width)
      );
      const factor = Math.exp(-event.deltaY * 0.008);
      onViewChange((previous) => {
        const zoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, previous.zoom * factor)
        );
        if (zoom === previous.zoom) {
          return previous;
        }
        const oldWidth = 1 / previous.zoom;
        const newWidth = 1 / zoom;
        const pointedTime =
          previous.anchor * (1 - oldWidth) + pointer * oldWidth;
        const anchor =
          zoom === 1
            ? pointer
            : Math.max(
                0,
                Math.min(1, (pointedTime - pointer * newWidth) / (1 - newWidth))
              );
        return { zoom, anchor };
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [onViewChange]);

  function zoomBy(factor: number) {
    onViewChange(({ zoom, anchor }) => ({
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * factor)),
      anchor,
    }));
  }

  function moveWaveform(event: PointerEvent<HTMLDivElement>) {
    const held = drag.current;
    if (held?.pointerId === event.pointerId) {
      onStartChange(
        held.start - (event.clientX - held.clientX) * held.secondsPerPixel
      );
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        aria-disabled={lastStart === 0}
        aria-label="Soundtrack excerpt start"
        aria-valuemax={lastStart}
        aria-valuemin={0}
        aria-valuenow={range.start}
        aria-valuetext={`${range.start.toFixed(2)} to ${range.end.toFixed(2)} seconds`}
        className="nodrag nopan min-w-0 cursor-grab touch-none select-none rounded-field border border-primary/50 bg-primary/15 outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        data-slot="audio-speed-waveform"
        onKeyDown={(event) => {
          const step = event.shiftKey ? 0.1 : 0.01;
          const offsets: Record<string, number> = {
            ArrowLeft: -step,
            ArrowRight: step,
            ArrowDown: -step,
            ArrowUp: step,
            PageDown: -visibleLength,
            PageUp: visibleLength,
          };
          const offset = offsets[event.key];
          if (event.key === "+" || event.key === "=" || event.key === "-") {
            zoomBy(event.key === "-" ? 0.5 : 2);
          } else if (event.key === "Escape" && drag.current) {
            const { pointerId, start } = drag.current;
            drag.current = null;
            if (event.currentTarget.hasPointerCapture(pointerId)) {
              event.currentTarget.releasePointerCapture(pointerId);
            }
            onStartChange(start);
          } else if (
            lastStart > 0 &&
            (offset !== undefined ||
              event.key === "Home" ||
              event.key === "End")
          ) {
            onStartChange(
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? lastStart
                  : range.start + (offset ?? 0)
            );
          } else {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.pointerId === event.pointerId) {
            drag.current = null;
          }
        }}
        onPointerCancel={(event) => {
          if (drag.current?.pointerId === event.pointerId) {
            onStartChange(drag.current.start);
            drag.current = null;
          }
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || lastStart === 0 || drag.current) {
            return;
          }
          const width = event.currentTarget.getBoundingClientRect().width;
          drag.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            start: range.start,
            secondsPerPixel: visibleLength / Math.max(1, width),
          };
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={moveWaveform}
        onPointerUp={(event) => {
          if (drag.current?.pointerId === event.pointerId) {
            moveWaveform(event);
            drag.current = null;
          }
        }}
        ref={surface}
        role="slider"
        tabIndex={0}
      >
        <svg
          aria-hidden
          className="pointer-events-none block h-14 w-full"
          preserveAspectRatio="none"
          viewBox={`${viewStart} 0 ${Math.max(0.01, viewWidth)} ${WAVE_HEIGHT}`}
        >
          <title>Soundtrack waveform</title>
          <defs>
            <clipPath id={clipId}>
              <rect
                height={WAVE_HEIGHT}
                width={toBin(windowLength)}
                x={toBin(range.start)}
              />
            </clipPath>
          </defs>
          <path
            className="stroke-muted-foreground/55"
            d={waveform}
            strokeWidth={0.8}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="stroke-foreground"
            clipPath={`url(#${clipId})`}
            d={waveform}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <line
            className="stroke-primary"
            vectorEffect="non-scaling-stroke"
            x1={playhead}
            x2={playhead}
            y1={0}
            y2={WAVE_HEIGHT}
          />
        </svg>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
        <p className="text-meta text-muted-foreground">
          Drag waveform to choose start
        </p>
        <fieldset
          aria-label="Waveform zoom"
          className="flex items-center gap-1"
        >
          <IconButton
            disabled={view.zoom <= MIN_ZOOM}
            icon={ZoomOut}
            label="Zoom out"
            onClick={() => zoomBy(0.5)}
            size="xs"
            variant="plain"
          />
          <output className="min-w-[5ch] text-center font-mono text-meta text-muted-foreground tabular-nums">
            {Math.round(view.zoom * 100)}%
          </output>
          <IconButton
            disabled={view.zoom >= MAX_ZOOM}
            icon={ZoomIn}
            label="Zoom in"
            onClick={() => zoomBy(2)}
            size="xs"
            variant="plain"
          />
        </fieldset>
      </div>
    </div>
  );
}
