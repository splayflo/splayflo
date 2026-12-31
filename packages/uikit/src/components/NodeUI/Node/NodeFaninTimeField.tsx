import { useState } from "react";
import { Input } from "@/components/Input";
import { cn } from "@/utils/cn";

export type NodeFaninTimeFieldProps = {
  /** The wire's label; the field is named "<label> time". */
  label: string;
  seconds: number;
  /** The time is worked out, not saved on the wire: it shows muted. */
  workedOut: boolean;
  /** The clip's length; a time past it is refused. */
  maxSeconds: number;
  disabled?: boolean;
  onChange: (seconds: number) => void;
  /** Typing ended: its changes were one edit. */
  onCommit: () => void;
};

/**
 * "3.5 s": a picture's moment in the clip, typed on its input row. A time
 * from 0 to the clip's end is applied as it is typed; one below 0 or past the
 * end is not applied, and the field reads invalid until the next keystroke;
 * an empty or unfinished value waits. Blur ends the edit and shows the wire's
 * time again.
 */
export function NodeFaninTimeField({
  label,
  seconds,
  workedOut,
  maxSeconds,
  disabled,
  onChange,
  onCommit,
}: NodeFaninTimeFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Input
        aria-invalid={invalid ? true : undefined}
        aria-label={`${label} time`}
        className={cn(
          // The color joins the Input's own transitions: a worked-out time
          // turning saved (and back on undo) is `feedback`.
          "nodrag nopan h-6 w-12 px-1.5 text-meta tabular-nums transition-[color,border-color,box-shadow] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          workedOut && "text-muted-foreground",
          invalid && "border-destructive"
        )}
        disabled={disabled}
        inputMode="decimal"
        max={maxSeconds}
        min={0}
        onBlur={() => {
          setDraft(null);
          setInvalid(false);
          onCommit();
        }}
        onChange={(event) => {
          const text = event.currentTarget.value;
          setDraft(text);
          // An empty value waits for more typing: Chromium reports a
          // half-typed "1." as "", and so is a field cleared to retype. Only
          // a number before the clip's start or past its end is refused.
          const typed = text.trim() === "" ? Number.NaN : Number(text);
          if (!Number.isFinite(typed)) {
            setInvalid(false);
            return;
          }
          const fits = typed >= 0 && typed <= maxSeconds;
          setInvalid(!fits);
          if (fits) {
            onChange(typed);
          }
        }}
        step={0.1}
        type="number"
        value={draft ?? String(Number(seconds.toFixed(1)))}
      />
      <span className="shrink-0">s</span>
    </span>
  );
}
