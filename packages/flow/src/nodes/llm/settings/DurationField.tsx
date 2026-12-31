import { ExpandBlock, Slider } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import { cn } from "@/utils/cn";
import { contractDurationChoices } from "./contractDurationChoices";
import type { DurationRange } from "./contractDurationRange";
import { DurationValue } from "./DurationValue";
import { FIELD_LABEL_CLASS } from "./fieldLabelClass";
import { SegmentedField } from "./SegmentedField";

/**
 * Above this many durations the segmented track squashes past reading. Every
 * irregular set the catalog publishes is far shorter. Longer sets use actual
 * seconds, with allowedValues preserving their exact choices.
 */
export const DURATION_SLIDER_THRESHOLD = 6;

export function DurationField(props: {
  durationsSeconds: readonly number[];
  /** A continuous numeric domain, instead of a finite set of durations. */
  range?: DurationRange;
  label?: string;
  /** The provider's shorter output limit with a last frame. Keep any longer authored value visible. */
  lastFrameMaximum?: number;
  value: number | undefined;
  disabled: boolean;
  wholeSeconds?: boolean;
  onChange: (value: number | undefined) => void;
}) {
  const label = props.label ?? "Duration";
  const maximum = props.lastFrameMaximum;
  const range = props.range
    ? {
        ...props.range,
        max: Math.min(props.range.max, maximum ?? props.range.max),
      }
    : undefined;
  const choices =
    maximum === undefined
      ? props.durationsSeconds
      : props.durationsSeconds.filter((seconds) => seconds <= maximum);
  const sliderChoices = range
    ? [
        range.min,
        ...contractDurationChoices({ minimum: range.min, maximum: range.max }),
        range.max,
      ]
    : choices;
  const overMaximum =
    maximum !== undefined && props.value !== undefined && props.value > maximum;
  const hint =
    maximum === undefined
      ? undefined
      : `With a last frame, the maximum is ${maximum}s.`;
  const index = props.value === undefined ? -1 : choices.indexOf(props.value);
  const isAuto = range
    ? props.value === undefined
    : index === -1 && !overMaximum;
  const sliderMinimum = range?.min ?? choices[0] ?? 0;
  const sliderMaximum = range?.max ?? choices.at(-1) ?? sliderMinimum;
  const sliderValue = Math.max(
    sliderMinimum,
    Math.min(
      sliderMaximum,
      isAuto ? sliderMinimum : (props.value ?? sliderMinimum)
    )
  );

  const limitHint = (
    <AnimatePresence initial={false}>
      {hint ? (
        <ExpandBlock containerClassName="-mt-1.5" key="last-frame-limit">
          <p className={cn(FIELD_LABEL_CLASS, "pt-1.5")}>{hint}</p>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );

  if (!range && choices.length <= DURATION_SLIDER_THRESHOLD) {
    const labels = choices.map((seconds) => `${seconds}s`);
    return (
      <div className="flex flex-col gap-1.5">
        <SegmentedField
          disabled={props.disabled}
          label={label}
          onChange={(next) => {
            const picked = next === undefined ? -1 : labels.indexOf(next);
            props.onChange(picked === -1 ? undefined : choices[picked]);
          }}
          options={labels}
          value={isAuto ? undefined : labels[index]}
        />
        {limitHint}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={FIELD_LABEL_CLASS}>{label}</span>
        {range ? (
          <DurationValue
            disabled={props.disabled}
            label={label}
            onChange={props.onChange}
            range={range}
            value={props.value}
            wholeSeconds={props.wholeSeconds}
          />
        ) : (
          <span className="text-foreground text-meta tabular-nums">
            {isAuto ? "Auto" : `${props.value}s`}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          className={cn(
            "rounded-md bg-muted px-2 py-1 font-medium text-meta text-muted-foreground transition-colors",
            "hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40",
            isAuto && "bg-accent text-accent-foreground"
          )}
          disabled={props.disabled}
          onClick={() => props.onChange(undefined)}
          type="button"
        >
          auto
        </button>
        <Slider
          allowedValues={sliderChoices}
          aria-label={label}
          className={cn("flex-1", isAuto && "opacity-60")}
          disabled={props.disabled}
          formatValue={(value) => `${value} seconds`}
          max={sliderMaximum}
          min={sliderMinimum}
          onValueChange={(values) => {
            const next = values[0];
            if (next !== undefined) {
              props.onChange(next);
            }
          }}
          scale={
            range
              ? props.wholeSeconds
                ? {
                    mode: "major",
                    majorStep: Math.max(
                      1,
                      Math.ceil((range.max - range.min) / 5)
                    ),
                  }
                : { mode: "full", majorStep: 5, minorStep: 1 }
              : { mode: "major" }
          }
          value={[sliderValue]}
        />
      </div>
      {limitHint}
    </div>
  );
}
