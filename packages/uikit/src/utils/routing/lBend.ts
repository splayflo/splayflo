import type { Point } from "@/utils/bezier";
import { simplify } from "./simplify";

/**
 * The fallback shape, used when no legal route exists — cards physically
 * overlapping, or the expansion cap reached. A single mid-span jog between the
 * two SOCKET points, not between stub ends: the fallback also fires when stub
 * fitting itself failed, and then there are no stub ends to jog between.
 *
 * Axis-aligned, so it renders like every other wire. It may cross a card: when
 * two cards overlap there is no path that does not.
 */
export function lBend(s: Point, t: Point): Point[] {
  const mx = (s.x + t.x) / 2;

  return simplify([s, { x: mx, y: s.y }, { x: mx, y: t.y }, t]);
}
