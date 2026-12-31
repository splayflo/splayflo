import { useMemo } from "react";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Slider } from "@/components/Slider";
import { RotateCcw } from "@/icons";
import {
  BANDS,
  DETECTOR_OPTIONS,
  DIRECTIONS,
  SUB_DETECTOR_OPTIONS,
} from "./constants";
import type { AudioSpeedSettings, BandId, SpeedPoint } from "./types";

export function AudioSpeedMixer({
  value,
  curve,
  index,
  solo,
  onSolo,
  onReset,
  onChange,
}: {
  value: AudioSpeedSettings;
  curve: readonly SpeedPoint[];
  index: number;
  solo: BandId | null;
  onSolo: (id: BandId | null) => void;
  onReset: () => void;
  onChange: (value: AudioSpeedSettings) => void;
}) {
  const soloBand = BANDS.find((band) => band.id === solo);
  const point = curve[index];
  const zero = 45;
  const trace = useMemo(() => {
    const bound = curve.reduce(
      (maximum, sample) => Math.max(maximum, sample.rate),
      3
    );
    return curve
      .map(
        (sample, i) =>
          `${i ? "L" : "M"}${(400 * i) / Math.max(1, curve.length - 1)},${zero - (40 * sample.rate) / bound}`
      )
      .join(" ");
  }, [curve]);
  return (
    <section
      aria-label="Band controls"
      className="@container/mix flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-col gap-1.5 border-border/75 border-b pb-2">
        <div className="flex items-baseline gap-2">
          <span className="font-medium text-sm">Playback speed</span>
          <span aria-live="polite" className="text-meta text-primary">
            {soloBand ? `${soloBand.label} only` : ""}
          </span>
          <output
            aria-live="off"
            className="ml-auto whitespace-nowrap font-mono text-sm tabular-nums"
            data-slot="audio-speed-rate"
          >
            {point ? `${point.rate.toFixed(2)}×` : "—"}
          </output>
        </div>
        <svg
          aria-label="Combined playback speed across the selected audio"
          className="h-11 w-full"
          preserveAspectRatio="none"
          role="img"
          viewBox="0 0 400 62"
        >
          <line
            className="stroke-muted-foreground/40"
            x1={0}
            x2={400}
            y1={zero}
            y2={zero}
          />
          <path
            className="fill-none stroke-primary dark:stroke-[var(--iris-11)]"
            d={trace}
            strokeWidth={1.7}
          />
          {point && (
            <line
              className="stroke-foreground/60"
              x1={(400 * index) / Math.max(1, curve.length - 1)}
              x2={(400 * index) / Math.max(1, curve.length - 1)}
              y1={0}
              y2={62}
            />
          )}
        </svg>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-meta text-muted-foreground">
          <span>
            Push{" "}
            <output aria-live="off" className="font-mono text-foreground">
              {point ? `+${point.forward.toFixed(2)}` : "—"}
            </output>
          </span>
          <span>
            Pull{" "}
            <output aria-live="off" className="font-mono text-foreground">
              {point ? point.backward.toFixed(2) : "—"}
            </output>
          </span>
          <span>
            Band sum{" "}
            <output aria-live="off" className="font-mono text-foreground">
              {point ? point.sum.toFixed(2) : "—"}
            </output>
          </span>
          <Button
            leftIcon={RotateCcw}
            onClick={onReset}
            size="xs"
            variant="plain"
          >
            Reset mix
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 divide-y divide-border/75">
        {BANDS.map((band) => {
          const setting = value.bands.find(
            (candidate) => candidate.id === band.id
          );
          if (!setting) {
            return null;
          }
          const update = (patch: Partial<typeof setting>) =>
            onChange({
              ...value,
              bands: value.bands.map((entry) =>
                entry.id === band.id ? { ...entry, ...patch } : entry
              ),
            });
          const detectors =
            band.id === "sub" ? SUB_DETECTOR_OPTIONS : DETECTOR_OPTIONS;
          return (
            <section
              aria-label={`${band.label} band`}
              className="grid min-w-0 gap-2 py-2"
              key={band.id}
            >
              <header className="grid min-w-0 grid-cols-[minmax(0,1fr)_6rem_auto_auto] items-center gap-2">
                <div className="min-w-0">
                  <h4 className="font-medium text-sm leading-tight">
                    {band.label}
                  </h4>
                  <span className="block text-meta text-muted-foreground tabular-nums">
                    {band.low.toLocaleString("en-US")}–
                    {band.high.toLocaleString("en-US")} Hz
                  </span>
                </div>
                <Select
                  onValueChange={(choice) => {
                    const option = detectors.find(
                      ({ value: detector }) => detector === choice
                    );
                    if (option) {
                      update({ detector: option.value });
                    }
                  }}
                  value={setting.detector}
                >
                  <SelectTrigger
                    aria-label={`${band.label} detector`}
                    className="min-w-0 font-sans"
                    size="xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="start" position="popper">
                    {detectors.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <fieldset className="w-max">
                  <legend className="sr-only">{band.label} direction</legend>
                  <SegmentedControl
                    items={DIRECTIONS}
                    onValueChange={(choice) => {
                      if (choice === "push" || choice === "pull") {
                        update({ direction: choice });
                      }
                    }}
                    value={setting.direction}
                  />
                </fieldset>
                <Button
                  aria-description={`Calculate preview speed using the ${band.label} band alone`}
                  aria-label={`Solo ${band.label} speed`}
                  aria-pressed={solo === band.id}
                  className="px-1.5 font-sans"
                  onClick={() => onSolo(solo === band.id ? null : band.id)}
                  size="xs"
                  title={`Preview speed from ${band.label} alone`}
                  variant={solo === band.id ? "default" : "outline"}
                >
                  Solo speed
                </Button>
              </header>
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-meta text-muted-foreground">
                  Strength
                </span>
                <div className="min-w-0 flex-1">
                  <Slider
                    aria-label={`${band.label} strength`}
                    formatValue={(strength) => `${strength} out of 10`}
                    max={10}
                    min={0}
                    onValueChange={([strength]) => {
                      if (strength !== undefined) {
                        update({ strength });
                      }
                    }}
                    scale={{ mode: "major", majorStep: 5 }}
                    scalePosition="top"
                    step={0.1}
                    value={[setting.strength]}
                  />
                </div>
                <output className="w-8 shrink-0 whitespace-nowrap text-right font-mono text-meta tabular-nums">
                  {Number(setting.strength.toFixed(1))}
                </output>
              </div>
            </section>
          );
        })}
      </div>
      <div className="grid @[17rem]/mix:grid-cols-[auto_minmax(0,1fr)_3.75rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-border/75 border-t pt-2">
        <span className="font-medium text-xs">Max pullback</span>
        <div className="@[17rem]/mix:col-span-1 col-span-2 @[17rem]/mix:col-start-2 col-start-1 @[17rem]/mix:row-start-1 row-start-2 min-w-0">
          <Slider
            aria-label="Max pullback"
            formatValue={(limit) =>
              limit === 0 ? "Off" : `${limit} milliseconds`
            }
            max={50}
            min={0}
            onValueChange={([reverseLimitMs]) => {
              if (reverseLimitMs !== undefined) {
                onChange({ ...value, reverseLimitMs });
              }
            }}
            scale={{ mode: "full", majorStep: 25, minorStep: 5 }}
            scalePosition="top"
            step={1}
            value={[value.reverseLimitMs]}
          />
        </div>
        <output className="@[17rem]/mix:col-start-3 col-start-2 row-start-1 text-right font-mono text-xs tabular-nums">
          {value.reverseLimitMs === 0 ? "Off" : `${value.reverseLimitMs} ms`}
        </output>
      </div>
    </section>
  );
}
