import type { Point } from "@/utils/bezier";
import type { Member } from "./types";

type Exit = { at: number; high: boolean };

function exits(m: Member, points: Point[]): Exit[] {
  const start = points[m.index];
  const end = points[m.index + 1];
  const before = points[m.index - 1];
  const after = points[m.index + 2];
  const along = (p: Point): number => (m.vertical ? p.y : p.x);
  const across = (p: Point): number => (m.vertical ? p.x : p.y);

  return [
    { at: along(start), high: across(before) > m.coord },
    { at: along(end), high: across(after) > m.coord },
  ];
}

const inside = (at: number, m: Member): boolean => at > m.lo && at < m.hi;

/**
 * Crossings between two runs on one lane if `a` takes the lower coordinate:
 * a run leaving `a` toward the high side crosses `b` when it leaves inside
 * `b`'s span, and a run leaving `b` toward the low side crosses `a` likewise.
 */
export function laneCrossings(
  a: Member,
  aPoints: Point[],
  b: Member,
  bPoints: Point[]
): number {
  let count = 0;

  for (const e of exits(a, aPoints)) {
    if (e.high && inside(e.at, b)) {
      count++;
    }
  }

  for (const e of exits(b, bPoints)) {
    if (!e.high && inside(e.at, a)) {
      count++;
    }
  }

  return count;
}
