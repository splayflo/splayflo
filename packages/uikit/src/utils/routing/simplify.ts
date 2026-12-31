import type { Point } from "@/utils/bezier";
import { COLLINEAR_EPS } from "./constants";

/**
 * Merge collinear runs. The tolerance absorbs float noise only — lattice
 * coordinates are exact after `forceExact`, so a genuinely straight run shares
 * its coordinate to well within it. The original 0.5 slack merged whole routes
 * into a single diagonal segment whenever two sockets sat a fraction apart.
 */
export function simplify(points: Point[]): Point[] {
  if (points.length < 3) {
    return [...points];
  }

  const out: Point[] = [points[0]];

  for (let i = 1; i < points.length - 1; i++) {
    const a = out.at(-1);
    const b = points[i];
    const c = points[i + 1];
    if (!a) {
      continue;
    }
    const collinear =
      (Math.abs(a.x - b.x) < COLLINEAR_EPS &&
        Math.abs(b.x - c.x) < COLLINEAR_EPS) ||
      (Math.abs(a.y - b.y) < COLLINEAR_EPS &&
        Math.abs(b.y - c.y) < COLLINEAR_EPS);

    if (!collinear) {
      out.push(b);
    }
  }

  const last = points.at(-1);
  if (last) {
    out.push(last);
  }

  return out;
}
