import type { CompositionPoint } from "@/components/Compositor/types";

export function rotatePoint(
  point: CompositionPoint,
  degrees: number
): CompositionPoint {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  };
}
