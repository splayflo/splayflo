import { cn } from "@/utils/cn";
import type { CanvasStatusDotProps } from "./CanvasStatusDot.types";

const STATUS_LABEL = {
  saved: "Canvas saved",
  saving: "Saving canvas…",
  failed: "Canvas not saved",
} satisfies Record<CanvasStatusDotProps["saveStatus"], string>;

const STATUS_COLOR = {
  saved: "bg-data-positive",
  saving: "bg-muted-foreground",
  failed: "bg-data-negative",
} satisfies Record<CanvasStatusDotProps["saveStatus"], string>;

/**
 * Save status, top-right of the canvas.
 *
 * A bare dot with no chip and no text: a "Saving…" ↔ "Saved" swap resized the
 * chrome on every autosave, the canvas name already lives in the canvas
 * drawer, and the app mark now carries identity from the opposite corner. The
 * label survives for screen readers and on hover. It turns red while the last
 * save failed: the failure toast goes away, the dot stays until a save works.
 *
 * The inset is 20px on both edges — the same square corner the mark takes
 * top-left and the orb takes bottom-right. An earlier version pushed the dot
 * down to 28px to centre it on the 34px mark, which bought an alignment
 * nobody reads across a canvas width and cost the even corner padding, which
 * everybody reads.
 */
export function CanvasStatusDot({ saveStatus }: CanvasStatusDotProps) {
  return (
    <output
      aria-label={STATUS_LABEL[saveStatus]}
      className={cn(
        "absolute top-[20px] right-[20px] z-[11] h-[7px] w-[7px] rounded-full shadow-glass transition-colors",
        STATUS_COLOR[saveStatus]
      )}
      title={STATUS_LABEL[saveStatus]}
    />
  );
}
