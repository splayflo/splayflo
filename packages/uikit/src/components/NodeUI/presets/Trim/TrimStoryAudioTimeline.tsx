import type { MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/Button";
import { ZoomIn, ZoomOut } from "@/icons";
import { TrimStoryAudioOverview } from "./TrimStoryAudioOverview";
import {
  type TrimEdge,
  type TrimRange,
  TrimStoryTimeline,
  type TrimViewport,
} from "./TrimStoryTimeline";
import { TrimStoryWaveform } from "./TrimStoryWaveform";
import { useTrimStoryAudio } from "./useTrimStoryAudio/useTrimStoryAudio";

const MIN_WINDOW_SECONDS = 0.125;
const WHEEL_ZOOM_RATE = 0.008;

export function TrimStoryAudioTimeline({
  duration,
  range,
  src,
  disabled,
  playbackTime,
  playing,
  onChange,
  onError,
}: {
  duration: number;
  range: TrimRange;
  src: string;
  disabled: boolean;
  playbackTime: MotionValue<number>;
  playing: boolean;
  onChange: (range: TrimRange, edge: TrimEdge) => void;
  onError: () => void;
}) {
  const decoded = useTrimStoryAudio(src, onError);
  const surface = useRef<HTMLDivElement>(null);
  const lastEdge = useRef<TrimEdge | null>(null);
  const [viewport, setViewport] = useState<TrimViewport | null>(null);
  const length = viewport ? viewport.to - viewport.from : duration;
  const minLength = Math.min(MIN_WINDOW_SECONDS, duration);
  const zoomDisabled = disabled || !decoded;

  function makeViewport(from: number, length: number) {
    if (length >= duration) {
      return null;
    }
    const left = Math.max(0, Math.min(duration - length, from));
    return { from: left, to: left + length };
  }

  function zoomBy(factor: number) {
    const from = viewport?.from ?? 0;
    const last = lastEdge.current === null ? null : range[lastEdge.current];
    const center =
      last !== null && last >= from && last <= from + length
        ? last
        : viewport
          ? from + length / 2
          : (range[0] + range[1]) / 2;
    const next = Math.max(minLength, Math.min(duration, length / factor));
    setViewport(makeViewport(center - next / 2, next));
  }

  useEffect(() => {
    const element = surface.current;
    if (!element || zoomDisabled) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      const zooming = event.ctrlKey || event.shiftKey;
      const panning = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!(zooming || panning)) {
        return;
      }
      const box = element
        .querySelector('[data-slot="slider-track"]')
        ?.getBoundingClientRect();
      if (!box || box.width <= 0) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const position = Math.max(
        0,
        Math.min(1, (event.clientX - box.left) / box.width)
      );
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.width : 1;
      const delta =
        (Math.abs(event.deltaY) > 0 ? event.deltaY : event.deltaX) * unit;
      const factor = Math.exp(-delta * WHEEL_ZOOM_RATE);

      setViewport((previous) => {
        const from = previous?.from ?? 0;
        const span = previous ? previous.to - from : duration;
        const next = zooming
          ? Math.max(minLength, Math.min(duration, span / factor))
          : span;
        if (next >= duration) {
          return null;
        }
        const offset = zooming
          ? (span - next) * position
          : event.deltaX * unit * (span / box.width);
        const left = Math.max(0, Math.min(duration - next, from + offset));
        return left === from && next === span
          ? previous
          : { from: left, to: left + next };
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [duration, minLength, zoomDisabled]);

  return (
    <div className="grid gap-1">
      <TrimStoryAudioOverview
        decoded={decoded}
        disabled={zoomDisabled}
        duration={duration}
        minimumWindow={minLength}
        onChange={setViewport}
        playbackTime={playbackTime}
        playing={playing}
        range={range}
        viewport={viewport}
      />
      <div className="nowheel relative" ref={surface}>
        {viewport && (
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-x-[22px] -top-3 h-4 w-[calc(100%-44px)] stroke-foreground/25"
            data-trim-zoom-guides
            preserveAspectRatio="none"
            viewBox="0 0 100 20"
          >
            <title>Overview window expanded into the trim waveform</title>
            <line
              vectorEffect="non-scaling-stroke"
              x1={(100 * viewport.from) / duration}
              x2="0"
              y1="0"
              y2="20"
            />
            <line
              vectorEffect="non-scaling-stroke"
              x1={(100 * viewport.to) / duration}
              x2="100"
              y1="0"
              y2="20"
            />
          </svg>
        )}
        <TrimStoryTimeline
          disabled={disabled}
          duration={duration}
          onChange={(next, edge) => {
            lastEdge.current = edge;
            onChange(next, edge);
          }}
          range={range}
          showRuler
          step={0.001}
          viewport={viewport}
          visual={<TrimStoryWaveform decoded={decoded} viewport={viewport} />}
        />
      </div>
      <div className="flex justify-end">
        <fieldset
          aria-label="Waveform zoom"
          className="flex items-center gap-1"
        >
          <IconButton
            disabled={!viewport}
            icon={ZoomOut}
            label="Zoom out"
            onClick={() => zoomBy(0.5)}
            size="xs"
            variant="plain"
          />
          <output className="min-w-[6ch] text-center font-mono text-meta text-muted-foreground tabular-nums">
            {Math.round((duration / length) * 100)}%
          </output>
          <IconButton
            disabled={zoomDisabled || length <= minLength + 0.000_001}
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
