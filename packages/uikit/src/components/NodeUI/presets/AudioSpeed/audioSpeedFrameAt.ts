import type { SpeedPoint } from "./types";

/** Shared source-frame lookup for preview, scrubbing, and rendering. */
export function audioSpeedFrameAt(
  curve: readonly SpeedPoint[],
  duration: number,
  elapsed: number
) {
  if (duration <= 0 || curve.length === 0) {
    return { index: -1, position: 0 };
  }
  const time = Math.max(0, Math.min(duration, elapsed));
  const step = duration / curve.length;
  const index = Math.min(curve.length - 1, Math.floor(time / step));
  const point = curve[index];
  return {
    index,
    position: point.position + point.rate * (time - index * step),
  };
}
