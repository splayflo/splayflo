/**
 * Next run count one step in `direction`, or null when the count already sits
 * at that bound — null is what disables the arm pointing that way, so the bound
 * is expressed once here rather than at each call site.
 *
 * The result is clamped into [min, max]. A count from outside the range (a
 * hand-edited canvas, a shrunk max) can therefore always be stepped back into
 * it; returning null there would disable both arms and strand the value.
 */
export function stepRunCount(
  count: number,
  direction: 1 | -1,
  min: number,
  max: number
): number | null {
  if (direction === 1 ? count >= max : count <= min) {
    return null;
  }
  return Math.min(Math.max(count + direction, min), max);
}
