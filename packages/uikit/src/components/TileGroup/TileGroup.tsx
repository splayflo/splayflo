import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import type * as React from "react";
import { cn } from "@/utils/cn";

export type TileItem = {
  value: string;
  label: string;
  /** Spoken name when the visible label is terse (e.g. "Portrait 4:3" for "3:4"). */
  ariaLabel?: string;
  /** What the tile draws above its label: an aspect-ratio shape, a palette. */
  glyph: React.ReactNode;
};

export type TileGroupProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Pressing the tile already on; contract settings record it as a choice. */
  onValueReselect?: (value: string) => void;
  items: readonly TileItem[];
  disabled?: boolean;
  /** Merged after the base classes: a wrapper sets its own column width here. */
  className?: string;
  /** `data-slot` of the group and of each tile, so a wrapper keeps its own names. */
  groupSlot?: string;
  tileSlot?: string;
};

/**
 * A single-choice group of tiles, each a glyph over a short label. For option
 * sets too long for a SegmentedControl track, where a picture is the fastest
 * way to tell the options apart.
 */
export function TileGroup(props: TileGroupProps) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn(
        // Tiles wrap into as many rows as the container needs, so no option can
        // end up past the edge where it can't be picked. auto-fit, not
        // auto-fill: a short row stretches instead of leaving empty columns.
        "grid grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))] gap-1",
        props.className
      )}
      data-slot={props.groupSlot ?? "tile-group"}
      disabled={props.disabled}
      onValueChange={(next: string) => {
        if (next === "") {
          props.onValueReselect?.(props.value);
          return;
        }
        props.onValueChange(next);
      }}
      type="single"
      value={props.value}
    >
      {props.items.map((item) => (
        <ToggleGroupPrimitive.Item
          aria-label={item.ariaLabel}
          className={cn(
            // Same surface recipe as the SegmentedControl track and pill, so
            // tiles and segments in one section read as one family.
            "flex flex-col items-center gap-1 rounded-field border border-glass-inset-border bg-glass-inset-bg px-0.5 py-1.5 text-muted-foreground outline-none transition-colors",
            "hover:text-foreground",
            "focus-visible:outline-[3px] focus-visible:outline-ring",
            "disabled:cursor-not-allowed disabled:opacity-40",
            "data-[state=on]:border-glass-border-strong data-[state=on]:bg-glass-raised-bg data-[state=on]:text-foreground data-[state=on]:shadow-[0_1px_2px_var(--glass-shadow)]"
          )}
          data-slot={props.tileSlot ?? "tile"}
          key={item.value}
          value={item.value}
        >
          {item.glyph}
          <span className="whitespace-nowrap font-medium text-[0.625rem] tabular-nums leading-none">
            {item.label}
          </span>
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}
