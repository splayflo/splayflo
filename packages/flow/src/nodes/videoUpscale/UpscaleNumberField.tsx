import { Input } from "@splayflo/uikit";
import * as React from "react";
import { FIELD_LABEL_CLASS } from "@/nodes/llm/settings/fieldLabelClass";

const NUMBER_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

type Parsed =
  | { kind: "empty" }
  | { kind: "number"; value: number }
  | { kind: "invalid" };

function parseDraft(draft: string): Parsed {
  const trimmed = draft.trim();
  if (trimmed === "") {
    return { kind: "empty" };
  }
  const value = NUMBER_TEXT.test(trimmed) ? Number(trimmed) : Number.NaN;
  return Number.isFinite(value)
    ? { kind: "number", value }
    : { kind: "invalid" };
}

export const NOT_A_NUMBER_MESSAGE = "Enter a number.";

/**
 * A number typed in full and committed on blur or Enter. It is a text field:
 * a number input reports "" for a partial entry such as "-", which would
 * silently reset the setting to fal's default. An empty field commits
 * undefined; a number outside the range is committed as typed, for the
 * setting check to refuse, and is never clamped. Text that is not a number
 * is committed nowhere: it stays in the field, marked invalid, and
 * `onInvalidChange` tells the host so it can keep Render off.
 */
export function UpscaleNumberField(props: {
  id: string;
  label: string;
  value: number | undefined;
  placeholder?: string;
  hint?: string;
  suffix?: string;
  disabled: boolean;
  onCommit: (value: number | undefined) => void;
  onInvalidChange?: (invalid: boolean) => void;
}) {
  const shown = props.value === undefined ? "" : String(props.value);
  const [draft, setDraft] = React.useState(shown);
  React.useEffect(() => {
    setDraft(shown);
  }, [shown]);
  const parsed = parseDraft(draft);
  const invalid = parsed.kind === "invalid";
  const { onInvalidChange } = props;
  React.useEffect(() => {
    onInvalidChange?.(invalid);
    return () => onInvalidChange?.(false);
  }, [invalid, onInvalidChange]);
  const commit = () => {
    if (parsed.kind === "invalid") {
      return;
    }
    const next = parsed.kind === "empty" ? undefined : parsed.value;
    if (next !== props.value) {
      props.onCommit(next);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label className={FIELD_LABEL_CLASS} htmlFor={props.id}>
        {props.label}
      </label>
      <div className="flex items-center gap-2">
        <Input
          aria-describedby={invalid ? `${props.id}-error` : undefined}
          aria-invalid={invalid ? true : undefined}
          className="h-7 text-xs"
          disabled={props.disabled}
          id={props.id}
          inputMode="decimal"
          onBlur={commit}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commit();
            }
          }}
          placeholder={props.placeholder}
          type="text"
          value={draft}
        />
        {props.suffix === undefined ? null : (
          <span className="shrink-0 text-meta text-muted-foreground tabular-nums">
            {props.suffix}
          </span>
        )}
      </div>
      {invalid ? (
        <p
          className="text-badge-danger-text text-meta"
          id={`${props.id}-error`}
        >
          {NOT_A_NUMBER_MESSAGE}
        </p>
      ) : null}
      {props.hint === undefined ? null : (
        <p className={FIELD_LABEL_CLASS}>{props.hint}</p>
      )}
    </div>
  );
}
