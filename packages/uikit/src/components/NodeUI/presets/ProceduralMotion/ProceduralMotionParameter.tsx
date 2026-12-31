import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { Slider } from "@/components/Slider";

export function ProceduralMotionParameter({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
  onCommit: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <SceneNumberField
        label={label}
        onChange={onChange}
        onCommit={onCommit}
        range={{ min, max }}
        step={step}
        unit={unit}
        value={value}
      />
      <Slider
        aria-label={`${label} slider`}
        max={max}
        min={min}
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            onChange(next);
          }
        }}
        onValueCommit={onCommit}
        step={step}
        value={[value]}
      />
    </div>
  );
}
