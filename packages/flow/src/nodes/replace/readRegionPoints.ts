import { validReplacePolygon } from "@splayflo/uikit/canvas-domain";
import { isRecord } from "@/utils/isRecord";

export function readRegionPoints(
  value: unknown
): { x: number; y: number }[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const points: { x: number; y: number }[] = [];
  for (const p of value) {
    if (
      !isRecord(p) ||
      typeof p.x !== "number" ||
      typeof p.y !== "number" ||
      !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)
    ) {
      return null;
    }
    points.push({ x: p.x, y: p.y });
  }
  return validReplacePolygon(points, 0, 0) ? points : null;
}
