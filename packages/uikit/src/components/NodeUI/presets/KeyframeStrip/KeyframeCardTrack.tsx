import { KEYFRAME_STRIP_THUMB_PX } from "./constants";
import { KeyframeThumb } from "./KeyframeThumb";
import type { KeyframeStripItem } from "./types";
import { useKeyframeDrag } from "./useKeyframeDrag";

type KeyframeCardTrackProps = {
  items: readonly KeyframeStripItem[];
  durationSeconds: number;
  /** Nothing drags or steps, and no thumbnail takes focus. */
  disabled: boolean;
  onMove: (id: string, time: number) => void;
  onGestureEnd: () => void;
};

function percent(time: number): string {
  return `${time * 100}%`;
}

function secondsText(time: number, durationSeconds: number): string {
  return `${Number((time * durationSeconds).toFixed(1))} s`;
}

/**
 * The strip on the card: each picture a 24 px thumbnail on a thin line, a
 * slider that drags along it or steps with the arrows, as on the timeline.
 */
export function KeyframeCardTrack({
  items,
  durationSeconds,
  disabled,
  onMove,
  onGestureEnd,
}: KeyframeCardTrackProps) {
  const { heldId, trackProps, onThumbKeyDown } = useKeyframeDrag({
    items,
    durationSeconds,
    disabled,
    onMove,
    onGestureEnd,
  });
  // One DOM order, the row numbers', whatever order the host hands them in:
  // a browser blurs a focused node React moves.
  const sliders = [...items].sort((a, b) => a.rank - b.rank);
  const held = items.find((item) => item.id === heldId);
  return (
    // Inset by half a thumbnail, so a picture at 0 or 1 has its outer edge on
    // the card's 16 px inset, where the header's text starts (the corner
    // rule); `px-[12px]` is half `KEYFRAME_STRIP_THUMB_PX`. The track inside
    // is the span the times map onto.
    <div className="size-full px-[12px]" data-slot="keyframe-strip-inset">
      <div
        className="size-full touch-none select-none"
        data-slot="keyframe-strip-track"
        {...trackProps}
      >
        <svg className="block size-full overflow-visible" role="presentation">
          <line
            className="stroke-glass-inset-border"
            strokeLinecap="round"
            strokeWidth={4}
            x1="0%"
            x2="100%"
            y1="50%"
            y2="50%"
          />
          {sliders.map((item) => (
            <svg
              aria-disabled={disabled ? true : undefined}
              aria-label={item.label}
              aria-valuemax={durationSeconds}
              aria-valuemin={0}
              aria-valuenow={Number((item.time * durationSeconds).toFixed(1))}
              aria-valuetext={secondsText(item.time, durationSeconds)}
              className="group outline-none"
              data-draggable={disabled ? undefined : ""}
              data-held={item.id === heldId ? "" : undefined}
              data-keyframe-id={item.id}
              data-slot="keyframe-strip-item"
              key={item.id}
              onKeyDown={(event) => onThumbKeyDown(event, item)}
              overflow="visible"
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the thumbnail is the slider, and SVG attributes place it on the track
              role="slider"
              tabIndex={disabled ? -1 : 0}
              x={percent(item.time)}
              y="50%"
            >
              <KeyframeThumb item={item} size={KEYFRAME_STRIP_THUMB_PX} />
            </svg>
          ))}
          {held === undefined ? null : (
            // The held thumbnail passes over the others as a copy drawn last,
            // which nothing can focus or press: the slider itself stays put.
            <svg
              aria-hidden="true"
              className="pointer-events-none"
              data-slot="keyframe-strip-held"
              overflow="visible"
              x={percent(held.time)}
              y="50%"
            >
              <KeyframeThumb item={held} size={KEYFRAME_STRIP_THUMB_PX} />
            </svg>
          )}
        </svg>
      </div>
    </div>
  );
}
