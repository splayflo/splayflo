import type { ParameterTick, SliderScale } from "./Slider.types";

/** Zero-aligned visual intervals; independent of the adjustment increment. */
export function buildParameterTicks(
  min: number,
  max: number,
  scale: SliderScale
): ParameterTick[] {
  if (!(max > min)) {
    return [];
  }
  const mode = scale.mode ?? "full";
  const format = scale.formatLabel ?? String;
  const ticks = new Map<number, ParameterTick>();
  if (mode !== "ends") {
    const target = (max - min) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const ratio = target / magnitude;
    const nice =
      (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * magnitude;
    const majorStep = scale.majorStep ?? nice;
    const minorStep = scale.minorStep ?? majorStep / 5;
    if (scale.marks) {
      for (const value of scale.marks) {
        if (Number.isFinite(value) && value >= min && value <= max) {
          ticks.set(value, { value, major: true, label: format(value) });
        }
      }
    } else {
      for (const [interval, major] of [
        [minorStep, false],
        [majorStep, true],
      ] satisfies [number, boolean][]) {
        if (
          (!major && mode !== "full") ||
          !Number.isFinite(interval) ||
          interval <= 0
        ) {
          continue;
        }
        const first = Math.ceil(min / interval);
        const last = Math.floor(max / interval);
        const stride = Math.max(1, Math.ceil((last - first + 1) / 400));
        for (let index = first; index <= last; index += stride) {
          const value = Number((index * interval).toPrecision(12));
          if (value < min || value > max) {
            continue;
          }
          ticks.set(value, {
            value,
            major,
            label: major ? format(value) : undefined,
          });
        }
      }
    }
  }
  for (const value of [min, max]) {
    ticks.set(value, { value, major: true, label: format(value) });
  }
  return [...ticks.values()].sort((a, b) => a.value - b.value);
}
