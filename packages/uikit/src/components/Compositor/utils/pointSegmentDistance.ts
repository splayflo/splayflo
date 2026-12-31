import type { CompositionPoint } from "@/components/Compositor/types";

export function pointSegmentDistance(
  point: CompositionPoint,
  a: CompositionPoint,
  b: CompositionPoint
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared
          )
        );
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}
