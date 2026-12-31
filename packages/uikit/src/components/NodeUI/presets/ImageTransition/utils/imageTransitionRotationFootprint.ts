/** Maximum rotated portrait/square/landscape footprint over an intrinsic spin. */
export function imageTransitionRotationFootprint(
  start: number,
  end: number,
  aspect: number
): { x: number; y: number } {
  const low = (Math.min(start, end) * Math.PI) / 180;
  const high = (Math.max(start, end) * Math.PI) / 180;
  if (high - low >= Math.PI) {
    return { x: Math.hypot(1, 1 / aspect), y: Math.hypot(1, aspect) };
  }
  let x = Math.max(
    Math.abs(Math.cos(low)) + Math.abs(Math.sin(low)) / aspect,
    Math.abs(Math.cos(high)) + Math.abs(Math.sin(high)) / aspect
  );
  let y = Math.max(
    Math.abs(Math.cos(low)) + Math.abs(Math.sin(low)) * aspect,
    Math.abs(Math.cos(high)) + Math.abs(Math.sin(high)) * aspect
  );
  for (const critical of [
    Math.atan(1 / aspect),
    -Math.atan(1 / aspect),
    Math.atan(aspect),
    -Math.atan(aspect),
  ]) {
    const angle = critical + Math.ceil((low - critical) / Math.PI) * Math.PI;
    if (angle <= high) {
      x = Math.max(
        x,
        Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)) / aspect
      );
      y = Math.max(
        y,
        Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)) * aspect
      );
    }
  }
  return { x, y };
}
