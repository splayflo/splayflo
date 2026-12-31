import { pointSegmentDistance } from "./pointSegmentDistance";

/** Ramer–Douglas–Peucker over a flat [x0, y0, x1, y1, ...] list, without recursion. */
export function simplifyStroke(
  points: readonly number[],
  tolerance: number
): number[] {
  const count = Math.floor(points.length / 2);
  if (count <= 2) {
    return [...points];
  }
  const at = (index: number) => ({
    x: points[index * 2] ?? 0,
    y: points[index * 2 + 1] ?? 0,
  });
  const keep = new Uint8Array(count);
  keep[0] = 1;
  keep[count - 1] = 1;
  const ranges: [number, number][] = [[0, count - 1]];
  while (ranges.length > 0) {
    const range = ranges.pop();
    if (!range) {
      break;
    }
    const [first, last] = range;
    let farthest = -1;
    let farthestDistance = tolerance;
    for (let index = first + 1; index < last; index += 1) {
      const distance = pointSegmentDistance(at(index), at(first), at(last));
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = index;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = 1;
      ranges.push([first, farthest], [farthest, last]);
    }
  }
  const result: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (keep[index]) {
      const point = at(index);
      result.push(point.x, point.y);
    }
  }
  return result;
}
