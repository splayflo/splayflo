/**
 * The value a keyframe list holds at `progress` (0 to 1), read straight
 * between keyframes. `times` places each keyframe as `motion` does; without
 * it, or when it does not match, keyframes are evenly spaced.
 */
export function sampleKeyframes(
  values: readonly number[],
  times: readonly number[] | undefined,
  progress: number
): number {
  const at = Math.min(1, Math.max(0, progress));
  const last = values.length - 1;
  const placed =
    times?.length === values.length
      ? times
      : values.map((_, index) => (last === 0 ? 0 : index / last));
  for (let index = 1; index <= last; index += 1) {
    const start = placed[index - 1] ?? 0;
    const end = placed[index] ?? 1;
    if (at <= end) {
      const from = values[index - 1] ?? 0;
      const to = values[index] ?? 0;
      const span = end - start;
      return span === 0 ? to : from + ((to - from) * (at - start)) / span;
    }
  }
  return values[last] ?? 0;
}
