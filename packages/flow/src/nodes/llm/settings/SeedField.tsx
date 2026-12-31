import { Button, Input } from "@splayflo/uikit";
import { Dices as DicesIcon } from "@splayflo/uikit/icons";
import { useEffect, useId, useState } from "react";
import { randomSeed } from "@/nodes/llm/randomSeed";
import { FIELD_LABEL_CLASS } from "./fieldLabelClass";
import { SettingHelp } from "./SettingHelp";

export function SeedField(props: {
  value: number | undefined;
  disabled: boolean;
  onChange: (value: number | undefined) => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState(() => props.value?.toString() ?? "");
  const valid =
    draft === "" ||
    (/^\d+$/.test(draft) && Number.isSafeInteger(Number(draft)));

  useEffect(() => {
    setDraft(props.value?.toString() ?? "");
  }, [props.value]);

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-0.5">
        <label className={FIELD_LABEL_CLASS} htmlFor={inputId}>
          Seed
        </label>
        <SettingHelp label="Seed">
          Leave empty for Auto: a new seed each run. Enter a number to reuse it.
          The dice picks a new fixed seed.
        </SettingHelp>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Input
          aria-invalid={!valid}
          aria-label="Seed value"
          className="h-7 w-20 px-1.5 text-right text-meta tabular-nums"
          disabled={props.disabled}
          id={inputId}
          inputMode="numeric"
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            const parsed = Number(text);
            if (text === "") {
              props.onChange(undefined);
            } else if (/^\d+$/.test(text) && Number.isSafeInteger(parsed)) {
              props.onChange(parsed);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setDraft(props.value?.toString() ?? "");
              event.currentTarget.blur();
            }
          }}
          placeholder="Auto"
          title={draft || "New seed each run"}
          type="text"
          value={draft}
        />
        <Button
          aria-label="Roll new seed"
          className="h-7 w-7 p-0"
          disabled={props.disabled}
          onClick={() => {
            const seed = randomSeed();
            setDraft(String(seed));
            props.onChange(seed);
          }}
          size="xs"
          variant="outline"
        >
          <DicesIcon aria-hidden className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
