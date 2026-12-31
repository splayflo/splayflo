import * as React from "react";
import {
  KEYFRAME_DRAG_THRESHOLD_PX,
  KEYFRAME_GRAB_PX,
  PLAYHEAD_KEY_STEP,
} from "@/components/NodeUI/CameraPathEditor/constants";
import { cn } from "@/utils/cn";

type Drag =
  | { kind: "scrub" }
  | { kind: "keyframe"; index: number; startX: number; moved: boolean };

type CameraTimelineProps = {
  /** Only their times are drawn; Camera Path and Camera Move both pass theirs. */
  keyframes: readonly { time: number }[];
  /** Normalized clip time. */
  playhead: number;
  /** The keyframe under the playhead, or -1. */
  activeIndex: number;
  /** Spoken with the playhead, e.g. "0:02.5 of 0:05.0". */
  valueText: string;
  disabled?: boolean;
  onSeek: (time: number) => void;
  onMoveKeyframe: (index: number, time: number) => void;
  onGestureEnd: () => void;
};

function clampTime(time: number): number {
  return Math.min(1, Math.max(0, time));
}

function percent(time: number): string {
  return `${time * 100}%`;
}

/**
 * The clip as a track: a diamond per keyframe and a playhead line. Press the
 * track to move the playhead, press a diamond to put the playhead on it, drag
 * a diamond to retime it. Arrow keys step the playhead, Page keys jump between
 * keyframes.
 */
export function CameraTimeline({
  keyframes,
  playhead,
  activeIndex,
  valueText,
  disabled,
  onSeek,
  onMoveKeyframe,
  onGestureEnd,
}: CameraTimelineProps) {
  const drag = React.useRef<Drag | null>(null);

  const timeAt = (element: HTMLDivElement, clientX: number): number => {
    const box = element.getBoundingClientRect();
    return box.width > 0 ? clampTime((clientX - box.left) / box.width) : 0;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    const x = event.clientX - box.left;
    let grabbed = -1;
    let nearest = KEYFRAME_GRAB_PX;
    for (const [index, keyframe] of keyframes.entries()) {
      const gap = Math.abs(keyframe.time * box.width - x);
      if (gap <= nearest) {
        nearest = gap;
        grabbed = index;
      }
    }
    element.setPointerCapture?.(event.pointerId);
    const keyframe = keyframes[grabbed];
    if (keyframe === undefined) {
      drag.current = { kind: "scrub" };
      onSeek(timeAt(element, event.clientX));
      return;
    }
    drag.current = {
      kind: "keyframe",
      index: grabbed,
      startX: event.clientX,
      moved: false,
    };
    onSeek(keyframe.time);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (current === null) {
      return;
    }
    const time = timeAt(event.currentTarget, event.clientX);
    if (current.kind === "scrub") {
      onSeek(time);
      return;
    }
    if (
      !current.moved &&
      Math.abs(event.clientX - current.startX) < KEYFRAME_DRAG_THRESHOLD_PX
    ) {
      return;
    }
    current.moved = true;
    onMoveKeyframe(current.index, time);
  };

  const onPointerEnd = () => {
    const current = drag.current;
    drag.current = null;
    if (current?.kind === "keyframe" && current.moved) {
      onGestureEnd();
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    let next: number | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      next = playhead + PLAYHEAD_KEY_STEP;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      next = playhead - PLAYHEAD_KEY_STEP;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = 1;
    } else if (event.key === "PageDown") {
      next = keyframes.find((keyframe) => keyframe.time > playhead)?.time ?? 1;
    } else if (event.key === "PageUp") {
      next =
        keyframes.filter((keyframe) => keyframe.time < playhead).at(-1)?.time ??
        0;
    }
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    onSeek(clampTime(next));
  };

  return (
    // Diamonds at either end overhang the track into the body's own inset,
    // so the track lines up with the rows around it.
    <div
      aria-disabled={disabled}
      aria-label="Playhead"
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(playhead * 100)}
      aria-valuetext={valueText}
      className={cn(
        "h-8 w-full touch-none select-none rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        disabled && "opacity-50"
      )}
      data-slot="camera-timeline"
      onKeyDown={onKeyDown}
      onLostPointerCapture={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      role="slider"
      tabIndex={disabled ? -1 : 0}
    >
      <svg aria-hidden="true" className="block size-full overflow-visible">
        <line
          className="stroke-glass-inset-border"
          strokeLinecap="round"
          strokeWidth={4}
          x1="0%"
          x2="100%"
          y1="50%"
          y2="50%"
        />
        {keyframes.map((keyframe, index) => (
          <svg
            aria-hidden="true"
            data-active={index === activeIndex ? "true" : undefined}
            data-slot="camera-timeline-keyframe"
            key={keyframe.time}
            overflow="visible"
            x={percent(keyframe.time)}
            y="50%"
          >
            <rect
              className={cn(
                "stroke-glass-bg",
                index === activeIndex ? "fill-primary" : "fill-foreground/80"
              )}
              height={10}
              rx={1.5}
              strokeWidth={1.5}
              transform="rotate(45)"
              width={10}
              x={-5}
              y={-5}
            />
          </svg>
        ))}
        <line
          className="stroke-primary"
          data-slot="camera-timeline-playhead"
          strokeWidth={2}
          x1={percent(playhead)}
          x2={percent(playhead)}
          y1="0%"
          y2="100%"
        />
      </svg>
    </div>
  );
}
