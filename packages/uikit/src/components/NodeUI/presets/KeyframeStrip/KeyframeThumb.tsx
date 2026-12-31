import * as React from "react";
import type { KeyframeStripItem } from "./types";

type KeyframeThumbProps = {
  item: KeyframeStripItem;
  /** Its side in pixels; it is drawn centered on its point. */
  size: number;
};

/**
 * One picture as a square centered on its point, inside the item's own
 * `<svg>`. A picture still to come is a dashed tile with its row number.
 */
export function KeyframeThumb({ item, size }: KeyframeThumbProps) {
  // An id usable in `url(#…)`: React's own carries characters it refuses.
  const clipId = `keyframe-thumb-${React.useId().replace(/[^\w-]/g, "")}`;
  const half = size / 2;
  const radius = size / 8;
  if (item.src === undefined) {
    return (
      <>
        <rect
          className="fill-glass-inset-bg stroke-muted-foreground/60 group-focus-visible:stroke-ring"
          height={size}
          rx={radius}
          strokeDasharray="3 2"
          strokeWidth={1}
          width={size}
          x={-half}
          y={-half}
        />
        <text
          className="fill-muted-foreground font-medium text-[10px] tabular-nums"
          data-slot="keyframe-thumb-rank"
          dominantBaseline="central"
          textAnchor="middle"
        >
          {item.rank}
        </text>
      </>
    );
  }
  return (
    <>
      <clipPath id={clipId}>
        <rect height={size} rx={radius} width={size} x={-half} y={-half} />
      </clipPath>
      <image
        clipPath={`url(#${clipId})`}
        height={size}
        href={item.src}
        preserveAspectRatio="xMidYMid slice"
        width={size}
        x={-half}
        y={-half}
      />
      <rect
        className="fill-none stroke-glass-bg group-focus-visible:stroke-ring"
        height={size}
        rx={radius}
        strokeWidth={1.5}
        width={size}
        x={-half}
        y={-half}
      />
    </>
  );
}
