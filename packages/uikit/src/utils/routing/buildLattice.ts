import type { Point } from "@/utils/bezier";
import { LATTICE_EPS, RING } from "./constants";
import { forceExact } from "./forceExact";
import type { Rect } from "./types";
import { uniqSorted } from "./uniqSorted";

export type Lattice = { xs: number[]; ys: number[] };

/**
 * Stage 1 — the orthogonal visibility graph. Candidate lines are the four edges
 * of every inflated box plus the two stubs; their intersections are the
 * vertices the search walks.
 *
 * A wire that must pass around the outside of the cluster needs a lane there,
 * but the clip rectangle is the wrong one to give it: the clip sits MARGIN units
 * out, which is a free straight highway cheaper than threading between cards.
 * A tight ring on the obstacle bounding box is routable without ever being worth
 * taking as a shortcut, and it bounds excursion at PAD + RING by construction.
 */
export function buildLattice(
  boxes: Rect[],
  s: Point,
  t: Point,
  clip: Rect | null
): Lattice {
  const rawX = [s.x, t.x];
  const rawY = [s.y, t.y];

  for (const b of boxes) {
    rawX.push(b.x, b.x + b.w);
    rawY.push(b.y, b.y + b.h);
  }

  if (boxes.length > 0) {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;

    for (const b of boxes) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }

    rawX.push(x0 - RING, x1 + RING);
    rawY.push(y0 - RING, y1 + RING);
  }

  let xs = uniqSorted(rawX, LATTICE_EPS);
  let ys = uniqSorted(rawY, LATTICE_EPS);

  if (clip) {
    xs = xs.filter(
      (v) => v >= clip.x - LATTICE_EPS && v <= clip.x + clip.w + LATTICE_EPS
    );
    ys = ys.filter(
      (v) => v >= clip.y - LATTICE_EPS && v <= clip.y + clip.h + LATTICE_EPS
    );
  }

  return { xs: forceExact(xs, [s.x, t.x]), ys: forceExact(ys, [s.y, t.y]) };
}
