import {
  type SliderScale as SliderValueScale,
  sliderFraction,
} from "@/components/NodeUI/presets/ParallaxScene/utils/sliderFraction";
import { valueAtFraction } from "@/components/NodeUI/presets/ParallaxScene/utils/valueAtFraction";
import { Slider, type SliderScale } from "@/components/Slider";

/** Steps across a log-scale slider's track. */
const LOG_STEPS = 1000;

type LabelledSliderProps = {
  label: string;
  /** The value as people read it, e.g. "200 mm". */
  readout: string;
  value: number;
  /** `step` applies on a linear scale; a log scale steps by equal ratios. */
  range: { min: number; max: number; step: number };
  /** Equal ratios take equal room: for values from meters to kilometers. */
  scale?: SliderValueScale;
  /** Decorative ticks, independent of the linear/log value mapping above. */
  visualScale?: SliderScale;
  /** A tick on the track at this value. */
  mark?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** The slide ended. */
  onCommit?: () => void;
};

export function LabelledSlider({
  label,
  readout,
  value,
  range,
  scale = "linear",
  visualScale,
  mark,
  disabled,
  onChange,
  onCommit,
}: LabelledSliderProps) {
  const log = scale === "log";
  const markAt =
    mark === undefined || !Number.isFinite(mark)
      ? null
      : sliderFraction(mark, range, scale) * 100;
  return (
    <div className="flex flex-col gap-2" data-slot="labelled-slider">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-meta text-muted-foreground">{label}</span>
        <span className="font-mono text-meta tabular-nums">{readout}</span>
      </div>
      <div className="relative">
        <Slider
          aria-label={label}
          disabled={disabled}
          formatValue={() => readout}
          max={log ? LOG_STEPS : range.max}
          min={log ? 0 : range.min}
          onValueChange={(values) => {
            const next = values[0];
            if (next !== undefined) {
              onChange(
                log ? valueAtFraction(next / LOG_STEPS, range, scale) : next
              );
            }
          }}
          onValueCommit={onCommit}
          scale={visualScale}
          step={log ? 1 : range.step}
          value={[
            log ? sliderFraction(value, range, scale) * LOG_STEPS : value,
          ]}
        />
        {markAt === null ? null : (
          <svg
            aria-hidden="true"
            // Match Slider's 22px axis inset and 44px interaction row.
            className="pointer-events-none absolute top-0 left-5.5 h-11 w-[calc(100%-2.75rem)]"
            preserveAspectRatio="none"
            viewBox="0 0 100 44"
          >
            <line
              className="stroke-muted-foreground"
              data-slot="labelled-slider-mark"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              x1={markAt}
              x2={markAt}
              y1={14}
              y2={30}
            />
          </svg>
        )}
      </div>
    </div>
  );
}
