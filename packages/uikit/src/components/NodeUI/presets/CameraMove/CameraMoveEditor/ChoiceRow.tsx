import { SegmentedControl } from "@/components/SegmentedControl";
import { pickOption } from "../utils/pickOption";

type ChoiceRowProps<T extends string> = {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onPick: (value: T) => void;
  disabled?: boolean;
};

/** One labelled segmented choice. */
export function ChoiceRow<T extends string>({
  label,
  options,
  labels,
  value,
  onPick,
  disabled,
}: ChoiceRowProps<T>) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 border-0 p-0"
    >
      <span className="text-meta text-muted-foreground">{label}</span>
      <SegmentedControl
        disabled={disabled}
        items={options.map((option) => ({
          value: option,
          label: labels[option],
        }))}
        onValueChange={(next) => {
          const picked = pickOption(options, next);
          if (picked !== undefined) {
            onPick(picked);
          }
        }}
        value={value}
      />
    </fieldset>
  );
}
