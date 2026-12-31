import * as React from "react";
import {
  KEYFRAME_LABEL_EVERY_SECONDS,
  KEYFRAME_TRACK_LAYOUT,
  KEYFRAME_TRACK_THUMB_PX,
} from "./constants";
import { KeyframeThumb } from "./KeyframeThumb";
import type { KeyframeStripItem } from "./types";
import { useKeyframeDrag } from "./useKeyframeDrag";

export type KeyframeTrackProps = {
  /** Focus the first picture when the timeline opens, for the keyboard. */
  autoFocus?: boolean;
  /** Nothing drags or steps: a run going, or a reader tab. */
  disabled?: boolean;
  items: readonly KeyframeStripItem[];
  durationSeconds: number;
  onMove: (id: string, time: number) => void;
  onGestureEnd: () => void;
};

const LAYOUT = KEYFRAME_TRACK_LAYOUT;

function percent(time: number): string {
  return `${time * 100}%`;
}

/**
 * The popped timeline: a ruler with a tick per second and its seconds at 0,
 * every 5 s and the end, and each picture as a thumbnail at its moment with
 * its seconds under it. A thumbnail drags along the track (pointer capture
 * on the track, as `CameraTimeline` drags a diamond) and steps with the arrow
 * keys, 0.1 s and 1 s with Shift. No playhead and no preview: the pictures at
 * their moments are all it shows.
 */
export function KeyframeTrack({
  autoFocus = false,
  disabled = false,
  items,
  durationSeconds,
  onMove,
  onGestureEnd,
}: KeyframeTrackProps) {
  const { heldId, trackProps, onThumbKeyDown } = useKeyframeDrag({
    items,
    durationSeconds,
    disabled,
    onMove,
    onGestureEnd,
  });
  const trackRef = React.useRef<HTMLDivElement>(null);
  // After the pop has moved the track into place (InlineExpand moves it in a
  // layout effect; this runs after), so the move does not blur it.
  React.useEffect(() => {
    if (!autoFocus) {
      return;
    }
    const first = trackRef.current?.querySelector('[role="slider"]');
    if (first instanceof SVGElement || first instanceof HTMLElement) {
      first.focus();
    }
  }, [autoFocus]);
  const seconds = (time: number) => Number((time * durationSeconds).toFixed(1));

  const wholeSeconds = Math.floor(durationSeconds + 1e-9);
  const ticks = Array.from({ length: wholeSeconds + 1 }, (_, second) => second);
  const labels = [
    ...new Set([
      ...ticks.filter((second) => second % KEYFRAME_LABEL_EVERY_SECONDS === 0),
      durationSeconds,
    ]),
  ];
  // The sliders keep one DOM order, their row numbers', whatever order the
  // host hands them in: a browser blurs a focused node React moves (Chromium
  // to <body>), and that blur would fold the pop.
  const sliders = [...items].sort((a, b) => a.rank - b.rank);
  const held = items.find((item) => item.id === heldId);

  return (
    <div
      className="relative w-full touch-none select-none"
      data-slot="keyframe-track"
      ref={trackRef}
      {...trackProps}
    >
      <svg
        className="block w-full overflow-visible"
        height={LAYOUT.height}
        role="presentation"
      >
        <line
          className="stroke-glass-inset-border"
          strokeLinecap="round"
          strokeWidth={4}
          x1="0%"
          x2="100%"
          y1={LAYOUT.rulerY}
          y2={LAYOUT.rulerY}
        />
        {durationSeconds > 0
          ? ticks.map((second) => (
              <line
                className="stroke-muted-foreground/50"
                data-slot="keyframe-track-tick"
                key={second}
                strokeWidth={1}
                x1={percent(second / durationSeconds)}
                x2={percent(second / durationSeconds)}
                y1={LAYOUT.rulerY}
                y2={
                  LAYOUT.rulerY +
                  (second % KEYFRAME_LABEL_EVERY_SECONDS === 0
                    ? LAYOUT.labeledTickPx
                    : LAYOUT.tickPx)
                }
              />
            ))
          : null}
        {durationSeconds > 0
          ? labels.map((second) => (
              <text
                className="fill-muted-foreground text-[10px] tabular-nums"
                data-slot="keyframe-track-label"
                key={second}
                textAnchor="middle"
                x={percent(second / durationSeconds)}
                y={LAYOUT.labelY}
              >
                {`${Number(second.toFixed(1))} s`}
              </text>
            ))
          : null}
        {sliders.map((item) => (
          <svg
            aria-disabled={disabled ? true : undefined}
            aria-label={item.label}
            aria-valuemax={durationSeconds}
            aria-valuemin={0}
            aria-valuenow={seconds(item.time)}
            aria-valuetext={`${seconds(item.time)} s`}
            className="group outline-none"
            data-draggable={disabled ? undefined : ""}
            data-held={item.id === heldId ? "" : undefined}
            data-keyframe-id={item.id}
            data-slot="keyframe-track-item"
            key={item.id}
            onKeyDown={(event) => onThumbKeyDown(event, item)}
            overflow="visible"
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the thumbnail is the slider, and SVG attributes place it on the track
            role="slider"
            tabIndex={0}
            x={percent(item.time)}
            y={LAYOUT.thumbCenterY}
          >
            <KeyframeThumb item={item} size={KEYFRAME_TRACK_THUMB_PX} />
            <text
              className="fill-foreground text-[10px] tabular-nums"
              data-slot="keyframe-track-seconds"
              textAnchor="middle"
              y={LAYOUT.secondsY - LAYOUT.thumbCenterY}
            >
              {`${seconds(item.time)} s`}
            </text>
            <circle
              className="fill-foreground"
              cy={LAYOUT.rulerY - LAYOUT.thumbCenterY}
              r={3}
            />
          </svg>
        ))}
        {held === undefined ? null : (
          // The held thumbnail passes over the others as a copy drawn last,
          // which nothing can focus or press: the slider itself stays put.
          <svg
            aria-hidden="true"
            className="pointer-events-none"
            data-slot="keyframe-track-held"
            overflow="visible"
            x={percent(held.time)}
            y={LAYOUT.thumbCenterY}
          >
            <KeyframeThumb item={held} size={KEYFRAME_TRACK_THUMB_PX} />
          </svg>
        )}
      </svg>
    </div>
  );
}
