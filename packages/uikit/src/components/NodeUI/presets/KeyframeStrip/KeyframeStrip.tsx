import * as React from "react";
import { IconButton } from "@/components/Button/IconButton";
import {
  InlineExpand,
  type InlineExpandHandle,
} from "@/components/InlineExpand";
import { Maximize2 } from "@/icons";
import { cn } from "@/utils/cn";
import {
  KEYFRAME_POP_HEIGHT_PX,
  KEYFRAME_POP_WIDTH_PX,
  KEYFRAME_POPPED_OWN_KEYS,
} from "./constants";
import { KeyframeCardTrack } from "./KeyframeCardTrack";
import { KeyframeTrack } from "./KeyframeTrack";
import type { KeyframeStripItem } from "./types";

export type KeyframeStripProps = {
  /** The pictures, in any order; the thumbnails keep their `rank` order. */
  items: readonly KeyframeStripItem[];
  /** The clip's length, for the header and the seconds on the track. */
  durationSeconds: number;
  /** Nothing drags and the timeline does not open: a reader tab, or a run going. */
  disabled?: boolean;
  /** A picture moved to `time`, a share of the clip; many per drag. */
  onMove: (id: string, time: number) => void;
  /** A drag or a key press ended: its moves were one edit. */
  onGestureEnd: () => void;
};

const POP_MIN_SIZE = { w: KEYFRAME_POP_WIDTH_PX, h: KEYFRAME_POP_HEIGHT_PX };

/**
 * The keyframes on the card: a header line, `Keyframes · 5 s` with the text
 * fields' expand button (⤢, "Open timeline"), over a thin track the card's width with
 * each picture as a small thumbnail at its moment. A thumbnail drags along the
 * track right on the card, or steps with the arrow keys. ⤢ pops a wide timeline
 * out over the canvas in place (`InlineExpand`, opened only by it), with
 * a ruler and bigger thumbnails; pressing away or Escape puts it back. The
 * pop is portalled to `body`, outside the canvas, so a drag in it never pans
 * or zooms the canvas; the card's strip is `nodrag nopan`. Positions are SVG
 * attributes, as `CameraTimeline` draws its diamonds.
 */
export function KeyframeStrip({
  items,
  durationSeconds,
  disabled = false,
  onMove,
  onGestureEnd,
}: KeyframeStripProps) {
  const pop = React.useRef<InlineExpandHandle>(null);
  return (
    <div className="flex flex-col gap-1.5" data-slot="keyframe-strip-root">
      <div className="flex items-center justify-between gap-2">
        <span
          className="truncate text-meta text-muted-foreground"
          data-slot="keyframe-strip-title"
        >
          {`Keyframes · ${Number(durationSeconds.toFixed(1))} s`}
        </span>
        <IconButton
          className="nodrag nopan text-muted-foreground"
          data-slot="keyframe-strip-timeline"
          disabled={disabled}
          icon={Maximize2}
          label="Open timeline"
          onClick={() => pop.current?.open()}
          size="xs"
          variant="ghost"
        />
      </div>
      <InlineExpand
        // A focused thumbnail's ring may pass the slot's edge by a hair.
        className="overflow-visible"
        disabled={disabled}
        handle={pop}
        manual
        popMinSize={POP_MIN_SIZE}
      >
        {({ popped }) => (
          // One element in both states, so focus stays inside it as it pops.
          // biome-ignore lint/a11y/useSemanticElements: a group that pops open in place, not a fieldset
          // biome-ignore lint/a11y/noNoninteractiveElementInteractions: it only keeps the thumbnails' keys from the card
          <div
            aria-disabled={disabled ? true : undefined}
            aria-label="Keyframes"
            className={cn(
              "nodrag nopan rounded-sm",
              popped
                ? "flex size-full flex-col justify-center px-[55px] py-[27px]"
                : "h-8 w-full"
            )}
            data-popped={popped ? "" : undefined}
            data-slot="keyframe-strip"
            onKeyDown={(event) => {
              // The pop is portalled, but React bubbles its keys to the card,
              // and React Flow's node wrapper acts on these.
              if (KEYFRAME_POPPED_OWN_KEYS.includes(event.key)) {
                event.stopPropagation();
              }
            }}
            role="group"
          >
            {popped ? (
              <KeyframeTrack
                autoFocus
                disabled={disabled}
                durationSeconds={durationSeconds}
                items={items}
                onGestureEnd={onGestureEnd}
                onMove={onMove}
              />
            ) : (
              <KeyframeCardTrack
                disabled={disabled}
                durationSeconds={durationSeconds}
                items={items}
                onGestureEnd={onGestureEnd}
                onMove={onMove}
              />
            )}
          </div>
        )}
      </InlineExpand>
    </div>
  );
}
