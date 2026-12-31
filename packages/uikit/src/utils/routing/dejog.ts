import type { Point } from "@/utils/bezier";
import { blockedH } from "./blockedH";
import { blockedV } from "./blockedV";
import { MIN_JOG } from "./constants";
import { simplify } from "./simplify";
import type { Rect } from "./types";

type Routed = { points: Point[] };

const AXIS_EPS = 0.5;
const MAX_PASSES = 3;

/**
 * Try to remove the short hop at `index` by sliding one neighbour onto the
 * other's line. Guarded on both the merged run and the segment feeding it, so
 * de-jogging can never undo the avoidance the search just paid for.
 */
function mergeJog(
  pts: Point[],
  index: number,
  boxes: Rect[],
  backward: boolean
): boolean {
  const a = pts[index];
  const b = pts[index + 1];
  const vertical = Math.abs(a.x - b.x) < AXIS_EPS;
  const p = pts[index - 1];
  const q = pts[index + 2];

  if (backward) {
    const g = pts[index - 2];

    if (!g) {
      return false;
    }

    if (vertical) {
      if (blockedH(b.y, p.x, q.x, boxes) || blockedV(p.x, g.y, b.y, boxes)) {
        return false;
      }

      pts[index - 1] = { ...p, y: b.y };
      pts[index] = { ...a, y: b.y };
    } else {
      if (blockedV(b.x, p.y, q.y, boxes) || blockedH(p.y, g.x, b.x, boxes)) {
        return false;
      }

      pts[index - 1] = { ...p, x: b.x };
      pts[index] = { ...a, x: b.x };
    }

    return true;
  }

  const h = pts[index + 3];

  if (!h) {
    return false;
  }

  if (vertical) {
    if (blockedH(a.y, p.x, q.x, boxes) || blockedV(q.x, a.y, h.y, boxes)) {
      return false;
    }

    pts[index + 1] = { ...b, y: a.y };
    pts[index + 2] = { ...q, y: a.y };
  } else {
    if (blockedV(a.x, p.y, q.y, boxes) || blockedH(q.y, a.x, h.x, boxes)) {
      return false;
    }

    pts[index + 1] = { ...b, x: a.x };
    pts[index + 2] = { ...q, x: a.x };
  }

  return true;
}

/**
 * A hop shorter than two corner radii renders as a pinch rather than a step.
 * Remove it where that is safe — and only there. A hop that survives is a
 * load-bearing lane change, not a defect.
 */
export function dejog(routes: Routed[], boxes: Rect[]): void {
  for (const r of routes) {
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const pts = r.points;
      let changed = false;

      for (let i = 1; i < pts.length - 2; i++) {
        const len = Math.hypot(
          pts[i + 1].x - pts[i].x,
          pts[i + 1].y - pts[i].y
        );

        if (len < AXIS_EPS || len >= MIN_JOG) {
          continue;
        }

        if (mergeJog(pts, i, boxes, true) || mergeJog(pts, i, boxes, false)) {
          changed = true;
          break;
        }
      }

      r.points = simplify(r.points);

      if (!changed) {
        break;
      }
    }
  }
}
