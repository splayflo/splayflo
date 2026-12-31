/** Fits width×height inside maxDimension×maxDimension preserving aspect. No-op when already within bounds. */
export function computeScaledDims(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width, height };
  }
  const scale = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
