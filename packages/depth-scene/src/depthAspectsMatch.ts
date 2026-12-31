/** True when an original and its depth map share one aspect ratio. */
export function depthAspectsMatch(
  width: number,
  height: number,
  depthWidth: number,
  depthHeight: number
): boolean {
  if (
    [width, height, depthWidth, depthHeight].some(
      (value) => !Number.isFinite(value) || value <= 0
    )
  ) {
    return false;
  }
  const difference = Math.abs(width / height / (depthWidth / depthHeight) - 1);
  // fal rounds input dimensions to multiples of 16; scaled same-crop maps work too.
  const rounding =
    16 / Math.min(width, depthWidth) + 16 / Math.min(height, depthHeight);
  return difference <= rounding;
}
