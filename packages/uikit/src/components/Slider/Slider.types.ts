import type * as SliderPrimitive from "@radix-ui/react-slider";
import type * as React from "react";

export type SliderScale = {
  mode?: "ends" | "major" | "full";
  majorStep?: number;
  minorStep?: number;
  /** Explicit numeric marks, positioned proportionally. */
  marks?: readonly number[];
  reference?: number;
  formatLabel?: (value: number) => string;
};

export type SliderProps = Omit<
  React.ComponentProps<typeof SliderPrimitive.Root>,
  "children" | "orientation"
> & {
  /** The shared slider is horizontal. */
  orientation?: "horizontal";
  handle?: "auto" | "grip" | "pointer" | "playhead";
  /** Decorative content aligned with the same time span as the playhead. */
  trackVisual?: React.ReactNode;
  showIndex?: boolean;
  scale?: false | SliderScale;
  /** Ruler below the rail by default; top mirrors the ruler and pointer. */
  scalePosition?: "top" | "bottom";
  /** Only these values are selectable; ticks alone never restrict values. */
  allowedValues?: readonly number[];
  formatValue?: (value: number) => string;
};

export type ParameterTick = {
  value: number;
  major: boolean;
  label?: string;
};
