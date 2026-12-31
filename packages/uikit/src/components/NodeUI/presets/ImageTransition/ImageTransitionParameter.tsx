import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { sliderFraction } from "@/components/NodeUI/presets/ParallaxScene/utils/sliderFraction";
import { valueAtFraction } from "@/components/NodeUI/presets/ParallaxScene/utils/valueAtFraction";
import { Slider } from "@/components/Slider";

/** A composition of the global Slider and an exact numeric field, not a separate slider. */
export function ImageTransitionParameter({
  label,
  help,
  unit,
  value,
  min,
  max,
  step,
  logarithmic = false,
  compact = false,
  disabled = false,
  onChange,
  onCommit,
}: {
  label: string;
  help: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  logarithmic?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
  onCommit: () => void;
}) {
  const range = { min, max };
  return (
    <div className="flex flex-col gap-1" title={compact ? help : undefined}>
      <SceneNumberField
        disabled={disabled}
        label={label}
        onChange={onChange}
        onCommit={onCommit}
        range={range}
        step={step}
        unit={unit}
        value={value}
      />
      <Slider
        aria-label={`${label} slider`}
        disabled={disabled}
        formatValue={() => `${Number(value.toFixed(2))}${unit}`}
        max={logarithmic ? 1000 : max}
        min={logarithmic ? 0 : min}
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            onChange(
              logarithmic ? valueAtFraction(next / 1000, range, "log") : next
            );
          }
        }}
        onValueCommit={onCommit}
        step={logarithmic ? 1 : step}
        value={[
          logarithmic ? sliderFraction(value, range, "log") * 1000 : value,
        ]}
      />
      <p className={compact ? "sr-only" : "text-meta text-muted-foreground"}>
        {help}
      </p>
    </div>
  );
}
