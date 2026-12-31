import type { Point } from "@/components/NodeUI/presets/ReplaceNode/types";
export function validPolygon(
  points: readonly Point[],
  minimumEdge = 1,
  minimumDoubleArea = 20
): boolean {
  if (points.length < 3) {
    return false;
  }
  const cross = (a: Point, b: Point, c: Point) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (
      (a.x === b.x && a.y === b.y) ||
      Math.hypot(a.x - b.x, a.y - b.y) < minimumEdge
    ) {
      return false;
    }
    area += a.x * b.y - b.x * a.y;
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) {
        continue;
      }
      const c = points[j],
        d = points[(j + 1) % points.length];
      const p = cross(a, b, c),
        q = cross(a, b, d),
        r = cross(c, d, a),
        s = cross(c, d, b);
      if (
        p * q <= 0 &&
        r * s <= 0 &&
        Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
        Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
        Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
        Math.max(c.y, d.y) >= Math.min(a.y, b.y)
      ) {
        return false;
      }
    }
  }
  return Math.abs(area) > minimumDoubleArea;
}
