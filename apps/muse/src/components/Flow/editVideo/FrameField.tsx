import { Input } from "@splayflo/uikit";
import { COMMIT_FIELD_KEY } from "./constants";

/** Commit on blur or Enter so a half-typed number never shifts the edit. */
export function FrameField({
  label,
  value,
  min,
  max,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-meta text-muted-foreground">
      {label}
      <Input
        defaultValue={value}
        disabled={disabled}
        key={value}
        max={max}
        min={min}
        onBlur={(event) => {
          const input = event.currentTarget;
          const next = Number.isFinite(input.valueAsNumber)
            ? Math.max(min, Math.min(max, Math.round(input.valueAsNumber)))
            : value;
          // A constrained move can stay put. Only show a new value when
          // the owner accepts the edit and supplies its resolved frame.
          input.value = String(value);
          if (next !== value) {
            onCommit(next);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.value = String(value);
            event.currentTarget.blur();
            return;
          }
          if (event.key === COMMIT_FIELD_KEY) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        type="number"
      />
    </label>
  );
}
