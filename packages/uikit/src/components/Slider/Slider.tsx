import * as SliderPrimitive from "@radix-ui/react-slider";
import { useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import { ParameterScale } from "./ParameterScale";
import { ParameterThumb } from "./ParameterThumb";
import type { SliderProps } from "./Slider.types";
import { useParameterGesture } from "./useParameterGesture";
import { useSliderWidth } from "./useSliderWidth";

export function Slider({
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  onValueChange,
  onValueCommit,
  minStepsBetweenThumbs = 0,
  disabled,
  inverted,
  dir,
  className,
  handle = "auto",
  trackVisual,
  showIndex = false,
  scale = false,
  scalePosition = "bottom",
  allowedValues,
  formatValue,
  ref,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  onKeyDown,
  ...props
}: SliderProps) {
  const root = useRef<HTMLSpanElement | null>(null);
  const track = useRef<HTMLSpanElement | null>(null);
  const attach = useCallback(
    (node: HTMLSpanElement | null) => {
      root.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );
  const allowed = useMemo(
    () =>
      allowedValues
        ? [
            ...new Set(
              allowedValues.filter(
                (number) =>
                  Number.isFinite(number) && number >= min && number <= max
              )
            ),
          ].sort((a, b) => a - b)
        : undefined,
    [allowedValues, min, max]
  );
  const lower = allowed?.[0] ?? min;
  const upper = allowed?.at(-1) ?? max;
  const [uncontrolled, setUncontrolled] = useState(
    () => defaultValue ?? [lower]
  );
  const values = value ?? uncontrolled;
  const change = (next: number[]) => {
    if (value === undefined) {
      setUncontrolled(next);
    }
    onValueChange?.(next);
  };
  const actualHandle =
    handle === "auto" ? (scale ? "pointer" : "grip") : handle;
  const gesture = useParameterGesture({
    ref: root,
    track,
    values,
    min: lower,
    max: upper,
    step,
    gap: minStepsBetweenThumbs * step,
    disabled,
    seekOnPress: actualHandle === "playhead",
    inverted,
    dir,
    allowedValues: allowed,
    change,
    commit: onValueCommit,
  });
  const width = useSliderWidth(root);
  const reversed =
    ((dir ??
      (root.current ? getComputedStyle(root.current).direction : "ltr")) ===
      "rtl") !==
    Boolean(inverted);
  const actualScale = useMemo(() => {
    if (
      !scale ||
      scale.marks !== undefined ||
      scale.majorStep !== undefined ||
      scale.minorStep !== undefined
    ) {
      return scale;
    }
    return { ...scale, marks: allowed };
  }, [scale, allowed]);
  return (
    <div
      className={cn(
        "relative w-full",
        scale ? "min-h-12" : "min-h-11",
        scale && scalePosition === "top" && "pt-1",
        disabled && "opacity-50",
        className
      )}
      data-slot="parameter-slider"
    >
      <SliderPrimitive.Root
        {...props}
        className="nodrag nokey nopan group/parameter relative flex h-11 w-full touch-none select-none items-center"
        data-dragging={gesture.dragging ? "" : undefined}
        data-handle={actualHandle}
        data-slot="slider"
        dir={dir}
        disabled={disabled}
        inverted={inverted}
        max={upper}
        min={lower}
        minStepsBetweenThumbs={minStepsBetweenThumbs}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          gesture.onKeyDown(event);
        }}
        onLostPointerCapture={(event) => {
          onLostPointerCapture?.(event);
          gesture.onLostPointerCapture();
        }}
        onPointerCancel={(event) => {
          onPointerCancel?.(event);
          gesture.onPointerCancel();
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          gesture.onPointerDown(event);
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          gesture.onPointerMove(event);
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event);
          gesture.onPointerUp();
        }}
        onValueChange={change}
        onValueCommit={onValueCommit}
        orientation="horizontal"
        ref={attach}
        step={step}
        value={values}
      >
        <SliderPrimitive.Track
          className={cn(
            "relative mx-[22px] h-px grow",
            trackVisual ? "bg-transparent" : "bg-border"
          )}
          data-slot="slider-track"
          ref={track}
        >
          {trackVisual && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-1/2 h-9 -translate-y-1/2"
              data-slot="slider-track-visual"
            >
              {trackVisual}
            </span>
          )}
        </SliderPrimitive.Track>
        {values.map((number, index) => (
          <ParameterThumb
            handle={actualHandle}
            index={index}
            // biome-ignore lint/suspicious/noArrayIndexKey: thumb identity follows its ordered value slot, as in Slider.
            key={index}
            label={props["aria-label"]}
            labelledBy={props["aria-labelledby"]}
            mirrored={Boolean(scale) && scalePosition === "top"}
            showIndex={showIndex}
            valueText={formatValue?.(number) ?? props["aria-valuetext"]}
          />
        ))}
      </SliderPrimitive.Root>
      {actualScale ? (
        <ParameterScale
          max={upper}
          min={lower}
          position={scalePosition}
          reversed={reversed}
          scale={actualScale}
          width={width}
        />
      ) : null}
    </div>
  );
}
