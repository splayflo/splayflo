import { AnimatePresence, useIsPresent } from "motion/react";
import { useEffect, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node/Node";
import { REGION_DELETE_KEYS } from "@/components/NodeUI/presets/ReplaceNode/constants";
import type { Region } from "@/components/NodeUI/presets/ReplaceNode/types";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Scan, Trash2 } from "@/icons";
import { cn } from "@/utils/cn";
import { SELECTION_FILL_CLASS } from "./selectionColors";

export function SelectionActions({
  area,
  areas,
  number,
  mode,
  zoomed,
  choosing,
  compact,
  disabled,
  onMode,
  onZoom,
  onRemove,
  onFinish,
  onSelectArea,
}: {
  area: Region;
  areas: readonly Region[];
  number: number;
  mode: "resize" | "points";
  zoomed: boolean;
  choosing: boolean;
  compact: boolean;
  disabled: boolean;
  onMode: (mode: "resize" | "points") => void;
  onZoom: () => void;
  onRemove: () => void;
  onFinish: () => void;
  onSelectArea: (id: string) => void;
}) {
  const present = useIsPresent();
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);
  useEffect(() => {
    if (!present || disabled) {
      setAreaMenuOpen(false);
    }
  }, [present, disabled]);
  const kind = compact && !zoomed ? "overview" : "geometry";
  const showDone = compact && zoomed && !choosing;
  return (
    <ExpandBlock>
      <div className="pt-3.5" data-selection-dock>
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: Routes keys from native selected-area controls without nudging geometry or leaking deletion to the canvas. */}
        <fieldset
          aria-label={`Selected area ${number}: ${area.name}`}
          className="flex w-full flex-wrap items-center justify-between gap-2"
          data-selection-actions={area.id}
          inert={!present}
          onKeyDown={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest('[role="listbox"]')
            ) {
              event.stopPropagation();
              return;
            }
            if (REGION_DELETE_KEYS.includes(event.key)) {
              event.preventDefault();
              event.stopPropagation();
              if (present && !disabled) {
                onRemove();
              }
            } else if (
              event.key.startsWith("Arrow") &&
              event.target instanceof Element &&
              event.target.closest(
                '[data-slot="segmented-control"], [role="combobox"]'
              )
            ) {
              event.stopPropagation();
            }
          }}
        >
          <div
            className={cn(
              "flex items-center justify-between gap-2",
              compact && !zoomed && "min-w-0 flex-1",
              compact && zoomed && !choosing && "w-full"
            )}
          >
            <Select
              disabled={disabled || !present}
              onOpenChange={setAreaMenuOpen}
              onValueChange={onSelectArea}
              open={present && !disabled && areaMenuOpen}
              value={area.id}
            >
              <SelectTrigger
                aria-label="Selected area"
                className="w-auto max-w-full bg-transparent font-sans"
                size="xs"
                title={`Area ${number} · ${area.name}`}
              >
                <SelectValue>
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        SELECTION_FILL_CLASS[area.tone ?? "red"]
                      )}
                    />
                    <span className="truncate">
                      <span className={cn(compact && "sr-only")}>Area </span>
                      {number} · {area.name}
                    </span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                data-inline-expand-focus-portal
                inert={disabled || !present}
              >
                {areas.map((item, index) => (
                  <SelectItem
                    disabled={disabled || !present}
                    key={item.id}
                    value={item.id}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          SELECTION_FILL_CLASS[item.tone ?? "red"]
                        )}
                      />
                      Area {index + 1} · {item.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span
              aria-hidden={!showDone}
              className={cn(
                "transition-opacity",
                !showDone && "sr-only pointer-events-none opacity-0"
              )}
            >
              <Node.Action
                aria-label="Back to full image"
                disabled={!showDone || disabled || !present}
                onClick={onFinish}
                shape="text"
              >
                Back to image
              </Node.Action>
            </span>
          </div>
          <AnimatePresence initial={false} mode="wait">
            <ExpandBlock key={kind} reveal="whole">
              <div className="flex max-w-full flex-wrap items-center gap-1">
                {compact && !zoomed ? (
                  <Node.Action
                    aria-label={`Edit ${area.name} shape`}
                    disabled={disabled || !present}
                    onClick={onZoom}
                    shape="text"
                  >
                    <Scan />
                    Edit shape
                  </Node.Action>
                ) : (
                  <>
                    <SegmentedControl
                      className="w-auto shrink-0 [&_[data-slot=segmented-control-item]]:whitespace-nowrap"
                      disabled={disabled || !present}
                      items={[
                        { value: "resize", label: "Resize" },
                        { value: "points", label: "Edit points" },
                      ]}
                      onValueChange={(value) => {
                        if (value === "resize" || value === "points") {
                          onMode(value);
                        }
                      }}
                      value={choosing ? "" : mode}
                    />
                    <Node.Action
                      aria-label={
                        zoomed ? "Show full image" : "Zoom to selected area"
                      }
                      disabled={disabled || !present}
                      onClick={onZoom}
                      shape="text"
                    >
                      {zoomed ? "Fit image" : "Zoom in"}
                    </Node.Action>
                  </>
                )}
                {compact && !zoomed ? null : (
                  <span
                    aria-hidden
                    className="mx-1 h-4 border-glass-inset-border border-l"
                  />
                )}
                <Node.Action
                  aria-label={`Delete ${area.name} area`}
                  disabled={disabled || !present}
                  onClick={onRemove}
                  shape={compact ? "icon" : "text"}
                  title={compact ? `Delete ${area.name} area` : undefined}
                  tone="danger"
                >
                  {compact ? <Trash2 /> : "Delete area"}
                </Node.Action>
              </div>
            </ExpandBlock>
          </AnimatePresence>
        </fieldset>
      </div>
    </ExpandBlock>
  );
}
