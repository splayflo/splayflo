import { Input } from "@splayflo/uikit";
import { useState } from "react";
import type { DurationRange } from "./contractDurationRange";

/** Exact entry preserves provider-accepted precision, independent of the drag increment. */
export function DurationValue({
  label,
  value,
  range,
  disabled,
  onChange,
  wholeSeconds,
}: {
  label: string;
  value: number | undefined;
  range: DurationRange;
  disabled: boolean;
  onChange: (value: number | undefined) => void;
  wholeSeconds?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex items-baseline gap-1 text-meta text-muted-foreground">
      <Input
        aria-label={`${label} in seconds`}
        className="h-7 w-20 px-2 text-right text-meta tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        disabled={disabled}
        inputMode="decimal"
        max={range.max}
        min={range.min}
        onBlur={(event) => {
          const text = event.currentTarget.value;
          const next = Number(text);
          if (wholeSeconds) {
            if (
              text.trim() === "" &&
              !event.currentTarget.validity.badInput &&
              value !== undefined
            ) {
              onChange(undefined);
            } else if (
              text.trim() !== "" &&
              Number.isFinite(next) &&
              next !== value
            ) {
              onChange(next);
            }
          } else if (
            text.trim() !== "" &&
            Number.isFinite(next) &&
            next >= range.min &&
            next <= range.max &&
            next !== value
          ) {
            onChange(next);
          }
          setDraft(null);
        }}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.value =
              value === undefined ? "" : String(value);
            setDraft(null);
            event.currentTarget.blur();
          } else if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        placeholder="Auto"
        step={wholeSeconds ? 1 : "any"}
        type="number"
        value={draft ?? (value === undefined ? "" : String(value))}
      />
      <span>s</span>
    </div>
  );
}
