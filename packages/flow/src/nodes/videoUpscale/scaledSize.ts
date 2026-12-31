/** The output size a ratio gives, to whole pixels (fal's rounding is not published). */
export function scaledSize(
  width: number,
  height: number,
  ratio: number
): { width: number; height: number } {
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  };
}
