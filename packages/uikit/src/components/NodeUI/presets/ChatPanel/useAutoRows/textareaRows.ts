/**
 * How many rows a textarea needs to show its text without scrolling, kept
 * between `min` and `max`. `scrollHeight` is the textarea's at one row, so it
 * holds the text's full height plus the vertical padding.
 */
export function textareaRows({
  scrollHeight,
  padding,
  lineHeight,
  min,
  max,
}: {
  scrollHeight: number;
  padding: number;
  lineHeight: number;
  min: number;
  max: number;
}): number {
  if (!(lineHeight > 0 && Number.isFinite(scrollHeight))) {
    return min;
  }
  // A sub-pixel rounding of the height must not read as one more line.
  const lines = Math.ceil((scrollHeight - padding) / lineHeight - 0.05);
  return Math.min(max, Math.max(min, lines));
}
