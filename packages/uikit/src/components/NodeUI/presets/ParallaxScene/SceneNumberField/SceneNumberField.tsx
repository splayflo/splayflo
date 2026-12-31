import { useId, useState } from "react";
import { Input } from "@/components/Input";
import { Node } from "@/components/NodeUI/Node";
import { RotateCcw } from "@/icons";
import { cn } from "@/utils/cn";

type SceneNumberFieldProps = {
  label: string;
  /** Shown after the number: "°", "mm", "m", "s". */
  unit: string;
  value: number;
  range: { min: number; max: number };
  /** The arrows' step; the value shows at its precision. */
  step: number;
  onChange: (value: number) => void;
  /** Typing ended: its changes were one edit. */
  onCommit: () => void;
  /** Absent, the field has no reset. */
  onReset?: () => void;
  disabled?: boolean;
  className?: string;
};

/**
 * "Pan 12 °": a number typed with its unit. A number in range is applied as
 * it is typed; anything else waits for more typing. Blur ends the edit.
 */
export function SceneNumberField({
  label,
  unit,
  value,
  range,
  step,
  onChange,
  onCommit,
  onReset,
  disabled,
  className,
}: SceneNumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const digits = Math.max(0, Math.ceil(-Math.log10(step)));
  return (
    <div
      className={cn(
        "flex items-center gap-1 text-meta text-muted-foreground",
        className
      )}
    >
      <label className="min-w-0 flex-1 truncate" htmlFor={id}>
        {label}
      </label>
      <Input
        aria-label={label}
        className="h-7 w-16 px-2 text-meta tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        disabled={disabled}
        id={id}
        inputMode="decimal"
        max={range.max}
        min={range.min}
        onBlur={() => {
          setDraft(null);
          onCommit();
        }}
        onChange={(event) => {
          const text = event.currentTarget.value;
          setDraft(text);
          const typed = Number(text);
          if (
            text.trim() !== "" &&
            Number.isFinite(typed) &&
            typed >= range.min &&
            typed <= range.max
          ) {
            onChange(typed);
          }
        }}
        step={step}
        type="number"
        value={draft ?? String(Number(value.toFixed(digits)))}
      />
      <span className="min-w-3 shrink-0">{unit}</span>
      {onReset ? (
        // A disabled field still resets: a camera moved before its depth map
        // was unplugged goes home this way, and Render comes back.
        <Node.Action
          aria-label={`Reset ${label}`}
          onClick={onReset}
          shape="inline"
        >
          <RotateCcw aria-hidden />
        </Node.Action>
      ) : null}
    </div>
  );
}
