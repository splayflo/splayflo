/** `value`, stopped at the ends of `range`. */
export function clamp(
  value: number,
  range: { min: number; max: number }
): number {
  return Math.min(range.max, Math.max(range.min, value));
}
