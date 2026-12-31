import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/utils/cn";
import type { SliderProps } from "./Slider.types";

type Props = {
  index: number;
  handle: Exclude<SliderProps["handle"], "auto" | undefined>;
  showIndex: boolean;
  mirrored: boolean;
  label?: string;
  labelledBy?: string;
  valueText?: string;
};

export function ParameterThumb({
  index,
  handle,
  showIndex,
  mirrored,
  label,
  labelledBy,
  valueText,
}: Props) {
  return (
    <SliderPrimitive.Thumb
      {...(label === undefined ? {} : { "aria-label": label })}
      aria-labelledby={labelledBy}
      aria-valuetext={valueText}
      className="group/parameter-thumb block size-11 shrink-0 rounded-md text-foreground outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
      data-index={index}
      data-slot="slider-thumb"
    >
      <svg
        aria-hidden="true"
        className={cn(
          "pointer-events-none size-11 fill-current",
          handle !== "playhead" &&
            "transition-colors group-hover/parameter-thumb:text-primary group-data-[dragging]/parameter:text-primary"
        )}
        viewBox="0 0 44 44"
      >
        <g
          transform={
            mirrored ? "translate(22 22) scale(1 -1)" : "translate(22 22)"
          }
        >
          {handle === "grip" && (
            <rect height={20} rx={3} width={6} x={-3} y={-10} />
          )}
          {handle === "pointer" && (
            <path d="M0-18Q3-18 3-15V-5Q3-3 1.5-1.5L0 0-1.5-1.5Q-3-3-3-5V-15Q-3-18 0-18Z" />
          )}
          {handle === "playhead" && (
            <rect
              data-part="playhead"
              height={34}
              rx={0.75}
              width={1.5}
              x={-0.75}
              y={-17}
            />
          )}
          {showIndex && handle !== "playhead" ? (
            <rect
              className="fill-card"
              height={4}
              rx={0.5}
              width={1}
              x={-0.5}
              y={handle === "grip" ? -2 : -6}
            />
          ) : null}
        </g>
      </svg>
    </SliderPrimitive.Thumb>
  );
}
