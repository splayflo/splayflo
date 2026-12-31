import { CinematicStyleColorPicker } from "@/components/NodeUI/presets/CinematicStyleNode/CinematicStyleColorPicker";
import {
  DEPTH_LIGHT_COLORS,
  DEPTH_LIGHT_RANGES,
} from "@/components/NodeUI/presets/DepthLight/constants";
import type { DepthLightKey } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { hexToLightColor } from "@/components/NodeUI/presets/DepthLight/utils/hexToLightColor";
import { lightColorToHex } from "@/components/NodeUI/presets/DepthLight/utils/lightColorToHex";
import {
  LIGHT_COLOR_NAMES,
  matchLightColor,
} from "@/components/NodeUI/presets/DepthLight/utils/matchLightColor";
import { LabelledSlider } from "@/components/NodeUI/presets/ParallaxScene/LabelledSlider/LabelledSlider";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { Check } from "@/icons";
import { cn } from "@/utils/cn";
import { DEPTH_LIGHT_COLOR_LABELS } from "./constants";

type LightKeyControlsProps = {
  value: DepthLightKey;
  disabled: boolean;
  onEdit: (patch: Partial<DepthLightKey>, gesture?: string) => void;
  onGestureEnd: () => void;
};

const SLIDERS = [
  { key: "intensity", label: "Intensity", show: (v: number) => v.toFixed(2) },
  { key: "cone", label: "Cone", show: (v: number) => `${Math.round(v)}°` },
  { key: "fog", label: "Fog", show: (v: number) => v.toFixed(2) },
  { key: "ambient", label: "Ambient", show: (v: number) => v.toFixed(2) },
  {
    key: "lightDepth",
    label: "Light depth",
    show: (v: number) => v.toFixed(2),
  },
] satisfies {
  key: "intensity" | "cone" | "fog" | "ambient" | "lightDepth";
  label: string;
  show: (value: number) => string;
}[];

function Swatch({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" className="size-full" viewBox="0 0 1 1">
      <circle cx={0.5} cy={0.5} fill={color} r={0.5} />
    </svg>
  );
}

// A hue wheel in 24 wedges, starting at the top. Each wedge is stroked in its
// own color so no seam shows between neighbors.
const WHEEL_WEDGES = Array.from({ length: 24 }, (_, index) => {
  const point = (step: number) => {
    const angle = (step / 24) * 2 * Math.PI - Math.PI / 2;
    return `${0.5 + 0.48 * Math.cos(angle)} ${0.5 + 0.48 * Math.sin(angle)}`;
  };
  return {
    d: `M0.5 0.5L${point(index)}A0.48 0.48 0 0 1 ${point(index + 1)}Z`,
    fill: `hsl(${index * 15} 90% 55%)`,
  };
});

/** The picker's tile: a color wheel, holding the custom color once one is in use. */
function ColorWheel({ custom }: { custom: string | null }) {
  return (
    <svg aria-hidden="true" className="size-full" viewBox="0 0 1 1">
      {WHEEL_WEDGES.map((wedge) => (
        <path
          d={wedge.d}
          fill={wedge.fill}
          key={wedge.fill}
          stroke={wedge.fill}
          strokeWidth={0.02}
        />
      ))}
      {custom && <circle cx={0.5} cy={0.5} fill={custom} r={0.3} />}
    </svg>
  );
}

/** The shown keyframe's color tiles and sliders: each edits that keyframe only. */
export function LightKeyControls({
  value,
  disabled,
  onEdit,
  onGestureEnd,
}: LightKeyControlsProps) {
  const slide = useSlideGesture(onGestureEnd);
  const selected = matchLightColor(value.color);
  const tile = (active: boolean) =>
    cn(
      "relative size-6 shrink-0 rounded-full border border-glass-inset-border p-0.5 transition disabled:opacity-50",
      active && "ring-2 ring-primary"
    );
  return (
    <div className="nodrag nokey nopan flex flex-col gap-3">
      <fieldset className="flex items-center gap-2" disabled={disabled}>
        <legend className="sr-only">Light color</legend>
        <span aria-hidden className="mr-auto text-meta text-muted-foreground">
          Color
        </span>
        {LIGHT_COLOR_NAMES.map((name) => (
          <button
            aria-label={DEPTH_LIGHT_COLOR_LABELS[name]}
            aria-pressed={selected === name}
            className={tile(selected === name)}
            disabled={disabled}
            key={name}
            onClick={() => onEdit({ color: [...DEPTH_LIGHT_COLORS[name]] })}
            title={DEPTH_LIGHT_COLOR_LABELS[name]}
            type="button"
          >
            <Swatch color={lightColorToHex(DEPTH_LIGHT_COLORS[name])} />
          </button>
        ))}
        <CinematicStyleColorPicker
          actionLabel="Use color"
          color={lightColorToHex(value.color)}
          onApply={(hex) => onEdit({ color: hexToLightColor(hex) })}
        >
          <button
            aria-label={DEPTH_LIGHT_COLOR_LABELS.custom}
            aria-pressed={selected === "custom"}
            className={tile(selected === "custom")}
            disabled={disabled}
            title={DEPTH_LIGHT_COLOR_LABELS.custom}
            type="button"
          >
            <ColorWheel
              custom={
                selected === "custom" ? lightColorToHex(value.color) : null
              }
            />
            {selected === "custom" && (
              <Check
                aria-hidden
                className="absolute inset-0 m-auto size-3 text-black/70"
              />
            )}
          </button>
        </CinematicStyleColorPicker>
      </fieldset>
      {SLIDERS.map((slider) => (
        <LabelledSlider
          disabled={disabled}
          key={slider.key}
          label={slider.label}
          onChange={(next) =>
            onEdit({ [slider.key]: next }, slide.gesture(slider.key))
          }
          onCommit={slide.end}
          range={DEPTH_LIGHT_RANGES[slider.key]}
          readout={slider.show(value[slider.key])}
          value={value[slider.key]}
        />
      ))}
    </div>
  );
}
