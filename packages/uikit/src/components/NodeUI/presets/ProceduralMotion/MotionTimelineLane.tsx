import { useMemo, useRef, useState } from "react";
import { IconButton } from "@/components/Button";
import { Pin } from "@/icons";
import { cn } from "@/utils/cn";
import type { MotionTrack } from "./timelineTypes";
import { sampleMotionTrack } from "./utils/sampleMotionTrack";

type Props = {
  label: string;
  duration: number;
  time: number;
  track: MotionTrack;
  selected: boolean;
  pinned: boolean;
  onSelect: () => void;
  onPin: () => void;
  onSeek: (time: number) => void;
  onMove: (from: number, to: number, final: boolean) => number;
  onCommit: () => void;
};

export function MotionTimelineLane({
  label,
  duration,
  time,
  track,
  selected,
  pinned,
  onSelect,
  onPin,
  onSeek,
  onMove,
  onCommit,
}: Props) {
  const [holdingKey, setHoldingKey] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    keyTime?: number;
    originalTime: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const graph = useMemo(() => {
    // Include both sides of step changes so a Hold has a vertical edge even on a short span.
    const samples = new Set(
      Array.from({ length: 97 }, (_, index) => (duration * index) / 96)
    );
    for (const key of track.keys) {
      if (key.time <= duration) {
        samples.add(key.time);
        samples.add(Math.max(0, key.time - 0.000_001));
      }
    }
    const points = Array.from(samples)
      .sort((a, b) => a - b)
      .map((at) => ({ at, value: sampleMotionTrack(track, at) }));
    const low = Math.min(...points.map((point) => point.value));
    const high = Math.max(...points.map((point) => point.value));
    const y = (value: number) =>
      high > low ? 34 - (24 * (value - low)) / (high - low) : 22;
    const line = points
      .map((point) => `${(point.at * 1000) / duration},${y(point.value)}`)
      .join(" ");
    return { y, line };
  }, [duration, track]);

  const pointerTime = (clientX: number) => {
    const box = rail.current?.getBoundingClientRect();
    if (!box?.width) {
      return time;
    }
    const seconds = ((clientX - box.left) * duration) / box.width;
    return Math.max(0, Math.min(duration, Math.round(seconds * 30) / 30));
  };
  const finishGesture = (pointerId: number, cancel: boolean) => {
    const active = drag.current;
    if (!active || pointerId !== active.pointerId) {
      return;
    }
    drag.current = null;
    setHoldingKey(false);
    if (cancel && active.keyTime !== undefined && active.moved) {
      onMove(active.keyTime, active.originalTime, true);
    } else if (cancel) {
      onSeek(active.originalTime);
    } else if (active.moved && active.keyTime !== undefined) {
      onCommit();
    }
  };
  const playhead = `${(time * 100) / duration}%`;
  return (
    <div
      className={cn(
        "grid grid-cols-[7.5rem_minmax(0,1fr)] items-center border-border/70 border-b transition-colors sm:grid-cols-[10rem_minmax(0,1fr)]",
        selected && "bg-accent/35"
      )}
    >
      <div className="flex min-w-0 items-center gap-1 pr-2">
        <IconButton
          aria-pressed={pinned}
          className={cn(pinned ? "text-primary" : "text-muted-foreground")}
          icon={Pin}
          label={`${pinned ? "Unpin" : "Pin"} ${label} lane`}
          onClick={onPin}
          size="xs"
          title={pinned ? "Unpin lane" : "Pin lane"}
          variant="plain"
        />
        <button
          aria-pressed={selected}
          className="min-w-0 flex-1 truncate rounded-sm text-left text-meta hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onSelect}
          type="button"
        >
          {label}
        </button>
      </div>
      <div
        aria-label={`${label} lane`}
        aria-valuemax={duration}
        aria-valuemin={0}
        aria-valuenow={time}
        aria-valuetext={`${time.toFixed(3)} seconds`}
        className={cn(
          "relative h-11 touch-none select-none border-border border-l outline-none focus-visible:ring-2 focus-visible:ring-ring",
          holdingKey ? "cursor-grabbing" : "cursor-crosshair"
        )}
        onKeyDown={(event) => {
          if (event.key === "Escape" && drag.current) {
            event.preventDefault();
            event.stopPropagation();
            finishGesture(drag.current.pointerId, true);
            return;
          }
          const forward = event.key === "ArrowRight";
          if (
            !(
              forward ||
              event.key === "ArrowLeft" ||
              event.key === "Home" ||
              event.key === "End" ||
              event.key === "PageUp" ||
              event.key === "PageDown"
            )
          ) {
            return;
          }
          event.preventDefault();
          onSelect();
          if (event.key === "PageDown" || event.key === "PageUp") {
            const nearest =
              event.key === "PageDown"
                ? track.keys.find(
                    (key) => key.time > time + 0.0001 && key.time <= duration
                  )
                : track.keys.filter((key) => key.time < time - 0.0001).at(-1);
            if (nearest) {
              onSeek(nearest.time);
            }
            return;
          }
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? duration
                : Math.max(
                    0,
                    Math.min(duration, time + (forward ? 1 : -1) / 30)
                  );
          if (
            event.shiftKey &&
            track.keys.some((key) => Math.abs(key.time - time) < 0.0001)
          ) {
            onMove(time, next, true);
          } else {
            onSeek(next);
          }
        }}
        onLostPointerCapture={(event) => finishGesture(event.pointerId, true)}
        onPointerCancel={(event) => finishGesture(event.pointerId, true)}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) {
            return;
          }
          const box = event.currentTarget.getBoundingClientRect();
          const x = event.clientX - box.left;
          const y = event.clientY - box.top;
          const hit = track.keys
            .filter((key) => key.time <= duration)
            .map((key) => ({
              key,
              distance: Math.hypot(
                (key.time * box.width) / duration - x,
                graph.y(key.value) - y
              ),
            }))
            .filter((entry) => entry.distance <= 12)
            .sort((left, right) => left.distance - right.distance)[0];
          event.currentTarget.setPointerCapture?.(event.pointerId);
          event.currentTarget.focus();
          setHoldingKey(Boolean(hit));
          drag.current = {
            pointerId: event.pointerId,
            keyTime: hit?.key.time,
            originalTime: hit?.key.time ?? time,
            startX: event.clientX,
            moved: false,
          };
          onSelect();
          onSeek(hit?.key.time ?? pointerTime(event.clientX));
        }}
        onPointerMove={(event) => {
          const active = drag.current;
          if (!active || active.pointerId !== event.pointerId) {
            return;
          }
          const next = pointerTime(event.clientX);
          if (active.keyTime === undefined) {
            onSeek(next);
          } else if (
            active.moved ||
            Math.abs(event.clientX - active.startX) >= 3
          ) {
            active.moved = true;
            active.keyTime = onMove(active.keyTime, next, false);
          }
        }}
        onPointerUp={(event) => finishGesture(event.pointerId, false)}
        ref={rail}
        role="slider"
        tabIndex={0}
        title="Drag a diamond to retime it. Arrow keys step frames. Shift with an arrow moves the selected key."
      >
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full"
          preserveAspectRatio="none"
          viewBox="0 0 1000 44"
        >
          <polyline
            className={cn(
              "transition-colors",
              selected ? "stroke-primary" : "stroke-foreground/55"
            )}
            fill="none"
            points={graph.line}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <line
            className="stroke-foreground/80"
            strokeWidth={1}
            x1={playhead}
            x2={playhead}
            y1="0%"
            y2="100%"
          />
          {track.keys
            .filter((key) => key.time <= duration)
            .map((key) => (
              <svg
                aria-hidden="true"
                key={key.time}
                overflow="visible"
                x={`${(100 * key.time) / duration}%`}
                y={graph.y(key.value)}
              >
                <circle
                  className={cn(
                    "pointer-events-auto fill-transparent",
                    holdingKey ? "cursor-grabbing" : "cursor-grab"
                  )}
                  r={12}
                />
                <path
                  className={cn(
                    "fill-background stroke-foreground/70 transition-colors",
                    selected &&
                      Math.abs(time - key.time) < 0.0001 &&
                      "fill-primary stroke-primary"
                  )}
                  d="M0 -5 L5 0 L0 5 L-5 0 Z"
                  strokeWidth={1.5}
                />
              </svg>
            ))}
        </svg>
      </div>
    </div>
  );
}
