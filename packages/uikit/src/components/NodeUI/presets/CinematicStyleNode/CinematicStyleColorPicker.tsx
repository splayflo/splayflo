import { type ReactNode, useState } from "react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { Button } from "@/components/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { nameColor } from "@/utils/color";

/** A color square, hue strip and hex field in a popover. The color applies
 *  on the action button, so dragging through the square is not a stream of
 *  edits; Cancel or a press outside leaves the list as it was. */
export function CinematicStyleColorPicker({
  color,
  actionLabel,
  onApply,
  children,
}: {
  /** The color the picker opens on, `#RRGGBB`. */
  color: string;
  actionLabel: string;
  onApply: (color: string) => void;
  /** The trigger: a button. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(color);
  return (
    <Popover
      onOpenChange={(next) => {
        if (next) {
          setDraft(color);
        }
        setOpen(next);
      }}
      open={open}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex w-60 flex-col gap-3 p-3"
        collisionPadding={8}
        data-slot="cinematic-style-color-picker"
      >
        <HexColorPicker
          className="h-36! w-full!"
          color={draft}
          onChange={(next) => setDraft(next.toUpperCase())}
        />
        <div className="flex items-center gap-2">
          <svg
            aria-hidden="true"
            className="size-6 shrink-0 rounded"
            viewBox="0 0 1 1"
          >
            <rect fill={draft} height={1} width={1} />
          </svg>
          <HexColorInput
            aria-label="Hex color"
            className="h-7 w-24 rounded-field border border-input bg-transparent px-2 font-mono text-xs uppercase"
            color={draft}
            onChange={(next) => setDraft(next.toUpperCase())}
            prefixed
          />
          <span className="min-w-0 flex-1 truncate text-meta text-muted-foreground">
            {nameColor(draft)}
          </span>
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setOpen(false)} size="xs" variant="outline">
            Cancel
          </Button>
          <Button
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
            size="xs"
          >
            {actionLabel}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
