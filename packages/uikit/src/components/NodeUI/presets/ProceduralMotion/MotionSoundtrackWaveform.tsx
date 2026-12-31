import { type RefObject, useMemo, useRef, useState } from "react";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import type { MotionTransport } from "./useMotionTransport";

// Read only the visible samples so the waveform follows the hand without
// running the seven frequency filters at every pointer move.
function waveformPath(source: AudioBuffer, start: number, duration: number) {
  const first = Math.round(start * source.sampleRate);
  const samples = Math.round(duration * source.sampleRate);
  const end = Math.min(source.length, first + samples);
  const hop = Math.max(1, Math.round(source.sampleRate / 60));
  const top: string[] = [],
    bottom: string[] = [];
  const planes = Array.from({ length: source.numberOfChannels }, (_, i) =>
    source.getChannelData(i)
  );
  for (let pos = first; pos < end; pos += hop) {
    const limit = Math.min(pos + hop, end);
    let peak = 0;
    for (const plane of planes) {
      for (let i = pos; i < limit; i++) {
        peak = Math.max(peak, Math.abs(plane[i]));
      }
    }
    const x = ((1000 * ((pos + limit) / 2 - first)) / samples).toFixed(2);
    const height = 15 * Math.min(1, peak);
    top.push(`L${x} ${(16 - height).toFixed(2)}`);
    bottom.push(`L${x} ${(16 + height).toFixed(2)}`);
  }
  return `M0 16 ${top.join(" ")} L${(1000 * (end - first)) / samples} 16 ${bottom.reverse().join(" ")} Z`;
}

function clock(seconds: number) {
  const hundredths = Math.round(seconds * 100);
  return `${Math.floor(hundredths / 6000)}:${String(Math.floor(hundredths / 100) % 60).padStart(2, "0")}.${String(hundredths % 100).padStart(2, "0")}`;
}

export function MotionSoundtrackWaveform({
  duration,
  transport,
  trackRef,
}: {
  duration: number;
  transport: MotionTransport;
  trackRef: RefObject<HTMLDivElement | null>;
}) {
  const { source, sourceStart, time, setSourceStart, seek } = transport;
  const max = Math.max(0, (source?.duration ?? 0) - duration);
  const slipping = max > 0;
  const [draft, setDraft] = useState<number | null>(null);
  const start = Math.min(draft ?? sourceStart, max);
  const clip = Math.min(duration, source?.duration ?? 0);
  const percent = (100 * clip) / duration;
  const head = (100 * time) / duration;
  const waveform = useMemo(
    () => (source ? waveformPath(source, start, duration) : ""),
    [source, start, duration]
  );
  const drag = useRef<{
    id: number;
    x: number;
    start: number;
    width: number;
    left: number;
  } | null>(null);
  const at = (x: number) => {
    const gesture = drag.current;
    if (!gesture) {
      return start;
    }
    if (slipping) {
      return Math.max(
        0,
        Math.min(
          max,
          gesture.start + ((gesture.x - x) * duration) / gesture.width
        )
      );
    }
    return Math.max(
      0,
      Math.min(duration, ((x - gesture.left) * duration) / gesture.width)
    );
  };
  const cancel = () => {
    const pointer = drag.current?.id;
    drag.current = null;
    const target = trackRef.current;
    target?.removeAttribute("data-dragging");
    if (pointer !== undefined && target?.hasPointerCapture?.(pointer)) {
      target.releasePointerCapture(pointer);
    }
    setDraft(null);
  };
  const description = slipping
    ? "Drag the waveform left for a later passage, or enter the song start in seconds."
    : "Drag to seek.";
  return (
    <>
      <div
        aria-label={slipping ? "Soundtrack excerpt" : "Seek soundtrack"}
        aria-valuemax={slipping ? max : duration}
        aria-valuemin={0}
        aria-valuenow={Number((slipping ? start : time).toFixed(3))}
        aria-valuetext={
          slipping
            ? `Song ${clock(start)} to ${clock(start + clip)}`
            : `${time.toFixed(2)} of ${duration.toFixed(2)} seconds`
        }
        className="relative h-10 touch-none select-none rounded-sm bg-muted/40 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-draggable=""
        onKeyDown={(event) => {
          if (drag.current && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            cancel();
            return;
          }
          const value = slipping ? start : time;
          const limit = slipping ? max : duration;
          const step = event.shiftKey ? 1 : 1 / 30;
          const values: Record<string, number> = {
            Home: 0,
            End: limit,
            ArrowLeft: value - step,
            ArrowRight: value + step,
          };
          if (values[event.key] === undefined) {
            return;
          }
          event.preventDefault();
          (slipping ? setSourceStart : seek)(
            Math.min(limit, Math.max(0, values[event.key]))
          );
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id === event.pointerId) {
            cancel();
          }
        }}
        onPointerCancel={(event) => {
          if (drag.current?.id === event.pointerId) {
            cancel();
          }
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) {
            return;
          }
          const box = event.currentTarget.getBoundingClientRect();
          if (!box.width) {
            return;
          }
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture?.(event.pointerId);
          event.currentTarget.setAttribute("data-dragging", "");
          drag.current = {
            id: event.pointerId,
            x: event.clientX,
            start,
            width: box.width,
            left: box.left,
          };
          if (slipping) {
            transport.pause();
            setDraft(start);
          } else {
            seek(at(event.clientX));
          }
        }}
        onPointerMove={(event) => {
          if (drag.current?.id === event.pointerId) {
            (slipping ? setDraft : seek)(at(event.clientX));
          }
        }}
        onPointerUp={(event) => {
          if (drag.current?.id !== event.pointerId) {
            return;
          }
          (slipping ? setSourceStart : seek)(at(event.clientX));
          cancel();
        }}
        ref={trackRef}
        role="slider"
        tabIndex={0}
        title={description}
      >
        <svg
          aria-hidden="true"
          className="block size-full"
          preserveAspectRatio="none"
          viewBox="0 0 1000 32"
        >
          <line className="stroke-border" x1="0" x2="100%" y1="16" y2="16" />
          {source && (
            <>
              <rect
                className="fill-primary/10"
                height="32"
                width={`${percent}%`}
              />
              <path className="fill-primary/80" d={waveform} />
              <line
                className="stroke-primary/70"
                data-part="clip-end"
                vectorEffect="non-scaling-stroke"
                x1={`${percent}%`}
                x2={`${percent}%`}
                y1="0"
                y2="32"
              />
            </>
          )}
          <line
            className="stroke-foreground"
            data-part="playhead"
            vectorEffect="non-scaling-stroke"
            x1={`${head}%`}
            x2={`${head}%`}
            y1="0"
            y2="32"
          />
        </svg>
      </div>
      <form
        className="mr-2"
        onSubmit={(event) => {
          event.preventDefault();
          event.currentTarget.querySelector("input")?.blur();
        }}
      >
        <SceneNumberField
          disabled={!slipping}
          label="Song start"
          onChange={(value) => {
            transport.pause();
            setDraft(value);
          }}
          onCommit={() => {
            if (draft !== null) {
              setSourceStart(draft);
              setDraft(null);
            }
          }}
          range={{ min: 0, max }}
          step={0.01}
          unit="s"
          value={start}
        />
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-meta text-muted-foreground">
        <span>
          {slipping
            ? "Drag waveform to choose passage"
            : "Drag waveform to seek"}
        </span>
        {source && (
          <span className="font-mono tabular-nums">
            {clock(start)} – {clock(start + clip)} of {clock(source.duration)}
          </span>
        )}
      </div>
    </>
  );
}
