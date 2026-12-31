import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildParameterTicks } from "./buildParameterTicks";
import type { SliderScale } from "./Slider.types";
import { selectParameterLabels } from "./selectParameterLabels";

type Props = {
  min: number;
  max: number;
  width: number;
  reversed: boolean;
  scale: SliderScale;
  position?: "top" | "bottom";
};

export function ParameterScale({
  min,
  max,
  width,
  reversed,
  scale,
  position: scalePosition = "bottom",
}: Props) {
  const above = scalePosition === "top";
  const ref = useRef<SVGSVGElement>(null);
  const ticks = useMemo(
    () => buildParameterTicks(min, max, scale),
    [min, max, scale]
  );
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const length = Math.max(44, width);
  const position = (value: number) =>
    22 +
    (reversed ? 1 - (value - min) / (max - min) : (value - min) / (max - min)) *
      (length - 44);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active) {
        return;
      }
      const renderedWidth = ref.current?.getBoundingClientRect().width ?? 0;
      const unitsPerPixel = renderedWidth > 0 ? length / renderedWidth : 1;
      const labels = Array.from(
        ref.current?.querySelectorAll<SVGTextElement>("[data-scale-label]") ??
          []
      ).map((element) => ({
        value: Number(element.dataset.scaleLabel),
        x: Number(element.getAttribute("x")),
        width: element.getBoundingClientRect().width * unitsPerPixel,
      }));
      const next = selectParameterLabels(labels);
      setVisible((previous) =>
        previous.size === next.size &&
        [...next].every((value) => previous.has(value))
          ? previous
          : next
      );
    };
    measure();
    document.fonts?.ready.then(measure);
    return () => {
      active = false;
    };
  }, [ticks, length, reversed]);
  let lastMinor = Number.NEGATIVE_INFINITY;
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-12 w-full font-mono text-[10px] text-muted-foreground"
      data-slot="parameter-slider-scale"
      ref={ref}
      viewBox={`0 0 ${length} 48`}
    >
      {ticks.map((tick) => {
        const x = position(tick.value);
        const drawTick = tick.major || Math.abs(x - lastMinor) >= 4;
        if (drawTick) {
          lastMinor = x;
        }
        return (
          <g key={tick.value}>
            {drawTick ? (
              <line
                className="stroke-current"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                x1={x}
                x2={x}
                y1={above ? 23 : 25}
                y2={tick.major ? (above ? 19 : 29) : above ? 21 : 27}
              />
            ) : null}
            {tick.label !== undefined ? (
              <text
                className="fill-current"
                data-scale-label={tick.value}
                textAnchor="middle"
                visibility={
                  tick.value === min ||
                  tick.value === max ||
                  visible.has(tick.value)
                    ? "visible"
                    : "hidden"
                }
                x={x}
                y={above ? 11 : 43}
              >
                {tick.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {(scale.mode ?? "full") === "full" &&
      scale.reference !== undefined &&
      scale.reference >= min &&
      scale.reference <= max ? (
        <path
          className="fill-primary"
          d={`M${position(scale.reference)} ${above ? 16 : 26}l3 3-3 3-3-3Z`}
          data-slot="parameter-slider-reference"
        />
      ) : null}
    </svg>
  );
}
