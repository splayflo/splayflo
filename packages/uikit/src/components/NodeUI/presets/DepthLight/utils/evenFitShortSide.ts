/** A side rounded to the nearest even number of pixels, never below 2. */
function evenSide(length: number): number {
  return Math.max(2, 2 * Math.round(length / 2));
}

/**
 * The size scaled so its short side is `shortSide` (never enlarged beyond the
 * size's own short side), each side even, as an H.264 frame needs.
 */
export function evenFitShortSide(
  size: { width: number; height: number },
  shortSide: number
): { width: number; height: number } {
  const own = Math.min(size.width, size.height);
  const scale = Math.min(shortSide, own) / own;
  return {
    width: evenSide(size.width * scale),
    height: evenSide(size.height * scale),
  };
}
