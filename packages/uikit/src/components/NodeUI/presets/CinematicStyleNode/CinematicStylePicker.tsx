import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TileGroup } from "@/components/TileGroup";
import { ChevronsUpDown } from "@/icons";
import type {
  CinematicStylePreset,
  CinematicStyleSet,
} from "./CinematicStyleNode.types";
import { CinematicStylePalette } from "./CinematicStylePalette";
import {
  CINEMATIC_STYLE_NONE,
  CINEMATIC_STYLE_SET_LABELS,
  CINEMATIC_STYLE_SET_OPTIONS,
} from "./constants";

/** A dashed bar: the None tile, read as "no palette". */
function NoneGlyph() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-full"
      preserveAspectRatio="none"
      viewBox="0 0 40 10"
    >
      <rect
        fill="none"
        height={8}
        rx={1.5}
        stroke="currentColor"
        strokeDasharray="2.5 2"
        strokeWidth={1}
        width={38}
        x={1}
        y={1}
      />
    </svg>
  );
}

export function CinematicStylePicker({
  presets,
  presetId,
  presetMissing = false,
  presetEdited = false,
  onPresetChange,
}: {
  presets: readonly CinematicStylePreset[];
  presetId: string | null;
  presetMissing?: boolean;
  /** The person changed the chosen preset's colors. */
  presetEdited?: boolean;
  onPresetChange: (presetId: string | null) => void;
}) {
  const chosen = presets.find((preset) => preset.id === presetId);
  const [open, setOpen] = useState(false);
  const [set, setSet] = useState<CinematicStyleSet>(chosen?.set ?? "grade");
  let tileValue = "";
  if (presetId === null) {
    tileValue = CINEMATIC_STYLE_NONE;
  } else if (chosen?.set === set) {
    tileValue = chosen.id;
  }

  return (
    <Popover
      onOpenChange={(next) => {
        if (next) {
          setSet(chosen?.set ?? "grade");
        }
        setOpen(next);
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        <button
          aria-label="Choose a style preset"
          className="flex h-(--node-row-line) w-full items-center gap-2 rounded-field border border-input/80 px-3 text-left"
          type="button"
        >
          {chosen ? (
            <CinematicStylePalette
              className="h-3 w-12 shrink-0"
              colors={chosen.colors}
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-sm">
            {chosen?.label ??
              (presetMissing ? "Preset no longer available" : "Choose a style")}
          </span>
          {chosen ? (
            <span className="text-meta text-muted-foreground">
              {presetEdited ? "Edited" : CINEMATIC_STYLE_SET_LABELS[chosen.set]}
            </span>
          ) : null}
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex w-[min(22rem,calc(100vw-1rem))] flex-col gap-3 p-3"
        collisionPadding={8}
      >
        <SegmentedControl
          items={CINEMATIC_STYLE_SET_OPTIONS}
          onValueChange={(value) => {
            const option = CINEMATIC_STYLE_SET_OPTIONS.find(
              (item) => item.value === value
            );
            if (option) {
              setSet(option.value);
            }
          }}
          value={set}
        />
        <TileGroup
          // Wide enough for the longest label ("Studio Glamour") on one line.
          className="grid-cols-[repeat(auto-fill,minmax(6rem,1fr))]"
          groupSlot="cinematic-style-tiles"
          items={[
            {
              value: CINEMATIC_STYLE_NONE,
              label: "None",
              glyph: <NoneGlyph />,
            },
            ...presets
              .filter((preset) => preset.set === set)
              .map((preset) => ({
                value: preset.id,
                label: preset.label,
                glyph: (
                  <CinematicStylePalette
                    className="h-5 w-full"
                    colors={preset.colors}
                  />
                ),
              })),
          ]}
          onValueChange={(value) => {
            onPresetChange(value === CINEMATIC_STYLE_NONE ? null : value);
            setOpen(false);
          }}
          onValueReselect={() => setOpen(false)}
          tileSlot="cinematic-style-tile"
          value={tileValue}
        />
      </PopoverContent>
    </Popover>
  );
}
