import type { Point } from "@/utils/bezier";
import { blockedH } from "./blockedH";
import { blockedV } from "./blockedV";
import type { Lattice } from "./buildLattice";
import { LATTICE_EPS, MAX_EXPAND, SHARE_RATE } from "./constants";
import { isOccupied } from "./isOccupied";
import type { Occupancy, Rect } from "./types";

/** Direction indices: 0 = +x, 1 = -x, 2 = +y, 3 = -y. */
const DX = [1, -1, 0, 0];
const DY = [0, 0, 1, -1];
const OPP = [1, 0, 3, 2];
const DIR_PLUS_X = 0;
const DIR_MINUS_X = 1;

type Node = { f: number; g: number; i: number; j: number; d: number };
type Came = { g: number; pi: number; pj: number; pd: number };

function push(heap: Node[], node: Node): void {
  heap.push(node);
  let i = heap.length - 1;

  while (i > 0) {
    const p = Math.floor((i - 1) / 2);

    if (heap[p].f <= heap[i].f) {
      break;
    }

    [heap[p], heap[i]] = [heap[i], heap[p]];
    i = p;
  }
}

function pop(heap: Node[]): Node {
  const top = heap[0];
  const last = heap.pop();

  if (last && heap.length > 0) {
    heap[0] = last;
    let i = 0;

    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;

      if (l < heap.length && heap[l].f < heap[m].f) {
        m = l;
      }

      if (r < heap.length && heap[r].f < heap[m].f) {
        m = r;
      }

      if (m === i) {
        break;
      }

      [heap[m], heap[i]] = [heap[i], heap[m]];
      i = m;
    }
  }

  return top;
}

function indexOfCoord(v: number, arr: number[]): number {
  return arr.findIndex((c) => Math.abs(c - v) < LATTICE_EPS);
}

/**
 * Stage 2 — A* over `(vertex, direction)`, not merely `vertex`. Moving costs the
 * segment length; changing direction costs `bend` on top, which is what separates
 * a route from a staircase. The heuristic is Manhattan distance, admissible
 * because it never over-estimates the length term and the bend term is
 * non-negative.
 *
 * The start leaves travelling +x. Arrival is accepted from any direction except
 * -x, which would double back over the final segment: perpendicular entry is
 * guaranteed by the stub, so demanding a straight +x approach as well made
 * targets reachable only from above or below unroutable.
 *
 * `occupancy` carries the lanes earlier routes in the batch already ride. A step
 * along one costs `SHARE_RATE` per unit on top, which is what makes a wire pick
 * a neighbouring lane and diverge at the first junction instead of shadowing
 * another wire for hundreds of pixels. It only adds cost, so the Manhattan
 * heuristic stays admissible.
 */
export function search(
  lattice: Lattice,
  boxes: Rect[],
  s: Point,
  t: Point,
  bend: number,
  occupancy?: Occupancy,
  self?: ReadonlySet<string>
): Point[] | null {
  const { xs, ys } = lattice;
  const w = xs.length;
  const si = indexOfCoord(s.x, xs);
  const sj = indexOfCoord(s.y, ys);
  const ti = indexOfCoord(t.x, xs);
  const tj = indexOfCoord(t.y, ys);

  if (si < 0 || sj < 0 || ti < 0 || tj < 0) {
    return null;
  }

  const key = (i: number, j: number, d: number): number => (j * w + i) * 4 + d;
  const hEst = (i: number, j: number): number =>
    Math.abs(xs[i] - xs[ti]) + Math.abs(ys[j] - ys[tj]);

  const best = new Map<number, Came>();
  const open: Node[] = [];

  best.set(key(si, sj, DIR_PLUS_X), { g: 0, pi: -1, pj: -1, pd: -1 });
  push(open, { f: hEst(si, sj), g: 0, i: si, j: sj, d: DIR_PLUS_X });

  let guard = 0;

  while (open.length > 0) {
    const cur = pop(open);

    if (++guard > MAX_EXPAND) {
      return null;
    }

    const rec = best.get(key(cur.i, cur.j, cur.d));

    if (!rec || cur.g > rec.g + 1e-6) {
      continue;
    }

    if (cur.i === ti && cur.j === tj && cur.d !== DIR_MINUS_X) {
      const points: Point[] = [];
      let i = cur.i;
      let j = cur.j;
      let d = cur.d;

      while (i >= 0) {
        points.push({ x: xs[i], y: ys[j] });
        const back = best.get(key(i, j, d));

        if (!back || back.pi < 0) {
          break;
        }

        const { pi, pj, pd } = back;
        i = pi;
        j = pj;
        d = pd;
      }

      return points.reverse();
    }

    for (let d = 0; d < 4; d++) {
      if (d === OPP[cur.d]) {
        continue;
      }

      const ni = cur.i + DX[d];
      const nj = cur.j + DY[d];

      if (ni < 0 || ni >= w || nj < 0 || nj >= ys.length) {
        continue;
      }

      const x1 = xs[cur.i];
      const y1 = ys[cur.j];
      const x2 = xs[ni];
      const y2 = ys[nj];

      if (d < 2 ? blockedH(y1, x1, x2, boxes) : blockedV(x1, y1, y2, boxes)) {
        continue;
      }

      const step = d < 2 ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
      const shared =
        SHARE_RATE > 0 &&
        occupancy &&
        isOccupied(
          occupancy,
          d >= 2,
          d < 2 ? y1 : x1,
          d < 2 ? x1 : y1,
          d < 2 ? x2 : y2,
          self
        );
      const ng =
        cur.g +
        step +
        (d === cur.d ? 0 : bend) +
        (shared ? step * SHARE_RATE : 0);
      const nk = key(ni, nj, d);
      const prev = best.get(nk);

      if (prev && prev.g <= ng + 1e-6) {
        continue;
      }

      best.set(nk, { g: ng, pi: cur.i, pj: cur.j, pd: cur.d });
      push(open, { f: ng + hEst(ni, nj), g: ng, i: ni, j: nj, d });
    }
  }

  return null;
}
