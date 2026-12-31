import { Slider, type SliderScale } from "@/components/Slider";

type PoseSliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value as the readout shows it. */
  display: string;
  visualScale?: SliderScale;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** The slide or key press ended: its changes were one edit. */
  onCommit: () => void;
};

/** One pose field: a label, its readout, and a slider. */
export function PoseSlider(props: PoseSliderProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-meta text-muted-foreground">{props.label}</span>
        <span className="font-mono text-foreground text-meta tabular-nums">
          {props.display}
        </span>
      </div>
      <Slider
        aria-label={props.label}
        disabled={props.disabled}
        formatValue={() => props.display}
        max={props.max}
        min={props.min}
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            props.onChange(next);
          }
        }}
        onValueCommit={props.onCommit}
        scale={props.visualScale}
        step={props.step}
        value={[props.value]}
      />
    </div>
  );
}
