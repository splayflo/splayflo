import type { CompositionPoint } from "@/components/Compositor/types";

export function normalizeBox(
  a: CompositionPoint,
  b: CompositionPoint
): { x: number; y: number; width: number; height: number } {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}
