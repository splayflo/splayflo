import type {
  Point,
  Region,
} from "@/components/NodeUI/presets/ReplaceNode/types";

/** Keep bounds available to crops and move every vertex with its region. */
export function regionWithPoints(
  region: Region,
  points: readonly Point[]
): Region {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  return {
    ...region,
    x,
    y,
    width,
    height,
    points: points.map((p) => ({
      x: (p.x - x) / width,
      y: (p.y - y) / height,
    })),
  };
}
