import type { SliderScale } from "./sliderFraction";

/** The value at `fraction` of the way along a slider over `range` (`sliderFraction` run backward). */
export function valueAtFraction(
  fraction: number,
  range: { min: number; max: number },
  scale: SliderScale
): number {
  const share = Math.min(1, Math.max(0, fraction));
  return scale === "log"
    ? range.min * (range.max / range.min) ** share
    : range.min + (range.max - range.min) * share;
}
