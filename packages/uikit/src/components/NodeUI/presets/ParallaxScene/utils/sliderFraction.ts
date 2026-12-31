/** How a slider spreads its range: evenly, or by equal ratios. */
export type SliderScale = "linear" | "log";

/**
 * Where `value` sits along a slider over `range`, 0 at min and 1 at max: by
 * difference on a linear scale, by ratio on a log one. A value outside the
 * range stops at its end.
 */
export function sliderFraction(
  value: number,
  range: { min: number; max: number },
  scale: SliderScale
): number {
  const fraction =
    scale === "log"
      ? Math.log(value / range.min) / Math.log(range.max / range.min)
      : (value - range.min) / (range.max - range.min);
  if (Number.isNaN(fraction)) {
    return 0;
  }
  return Math.min(1, Math.max(0, fraction));
}
