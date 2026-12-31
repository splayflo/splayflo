/**
 * Turns median depths (0 near … 255 far) into parallax factors: the nearest
 * becomes 1, the farthest 0, linear between. Null when the medians give no
 * scale (fewer than two different values).
 *
 * Marigold's depth is relative, not distance, so this gets the order right
 * and the spacing approximately; a manual override fixes the rest.
 */
export function depthFactors(
  medians: readonly (number | null)[]
): (number | null)[] | null {
  const measured = medians.filter(
    (median): median is number => median !== null
  );
  if (measured.length === 0) {
    return null;
  }
  const near = Math.min(...measured);
  const far = Math.max(...measured);
  if (far === near) {
    return null;
  }
  return medians.map((median) =>
    median === null ? null : (far - median) / (far - near)
  );
}
