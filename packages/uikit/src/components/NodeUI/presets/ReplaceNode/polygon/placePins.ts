import type { Point } from "@/components/NodeUI/presets/ReplaceNode/types";
import { AXIS_X, BOTTOM, LEFT, TOP } from "./constants";

type Outline = { id: string; points: readonly Point[] };
type Side = "top" | "bottom" | "left" | "right";
export type PlacedPin = { id: string; center: Point; side: Side };
export const PIN_TARGET = 38;
const HALF = PIN_TARGET / 2;

/** Dock the label to an actual contour crossing, with its touch target extending outward. */
export function placePins(
  outlines: readonly Outline[],
  width: number,
  height: number
): PlacedPin[] {
  const pins: PlacedPin[] = [];
  const vertices = outlines.flatMap((outline) => outline.points);
  for (const { id, points } of outlines) {
    if (points.length < 3) {
      continue;
    }
    let best: PlacedPin | undefined;
    let bestCost = Number.POSITIVE_INFINITY;
    const consider = (side: Side, center: Point, inward = false) => {
      const { x, y } = center;
      if (x < 0 || x > width || y < 0 || y > height) {
        return;
      }
      const overlaps = pins.filter(
        (p) =>
          Math.abs(p.center.x - x) < PIN_TARGET &&
          Math.abs(p.center.y - y) < PIN_TARGET
      ).length;
      const underExpand = x + HALF > width - 40 && y - HALF < 40;
      const clipped =
        x < HALF || x > width - HALF || y < HALF || y > height - HALF;
      // A clear, complete hit target wins. Among those, keep the vertices exposed.
      const cost =
        overlaps * 8 +
        Number(underExpand) * 4 +
        Number(clipped) * 2 +
        Number(inward) +
        Number(
          vertices.some(
            (p) => Math.abs(p.x - x) < HALF + 1 && Math.abs(p.y - y) < HALF + 1
          )
        );
      if (cost < bestCost) {
        best = { id, center, side };
        bestCost = cost;
      }
    };
    for (const side of ["top", "right", "left", "bottom"] satisfies Side[]) {
      const axis = side === TOP || side === BOTTOM ? "x" : "y";
      const cross = axis === AXIS_X ? "y" : "x";
      const coords = points.map((p) => p[axis]);
      const lo = Math.max(0, Math.min(...coords));
      const hi = Math.min(
        axis === AXIS_X ? width : height,
        Math.max(...coords)
      );
      if (lo > hi) {
        continue;
      }
      const mid = (lo + hi) / 2;
      const steps = Math.max(1, Math.ceil((hi - lo) / PIN_TARGET));
      const cuts = [
        mid,
        ...coords.filter((at) => at >= lo && at <= hi),
        ...Array.from(
          { length: steps + 1 },
          (_, i) => lo + ((hi - lo) * i) / steps
        ),
      ];
      for (const cut of new Set(
        cuts.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))
      )) {
        const crossings: number[] = [];
        for (const [i, a] of points.entries()) {
          const b = points[(i + 1) % points.length];
          if (
            a[axis] === b[axis] ||
            cut < Math.min(a[axis], b[axis]) ||
            cut > Math.max(a[axis], b[axis])
          ) {
            continue;
          }
          const t = (cut - a[axis]) / (b[axis] - a[axis]);
          const at = a[cross] + t * (b[cross] - a[cross]);
          if (at >= 0 && at <= (axis === AXIS_X ? height : width)) {
            crossings.push(at);
          }
        }
        if (!crossings.length) {
          continue;
        }
        const lowSide = side === TOP || side === LEFT;
        const edge = lowSide ? Math.min(...crossings) : Math.max(...crossings);
        // Keep the hit box 2 px clear of the contour so its vertices stay editable.
        const offset = lowSide ? -(HALF + 2) : HALF + 2;
        const centerAt = (at: number) =>
          axis === AXIS_X ? { x: cut, y: at } : { x: at, y: cut };
        consider(side, centerAt(edge + offset));
        // At an image boundary the label can sit inside the same edge.
        const opposite = {
          top: "bottom",
          bottom: "top",
          left: "right",
          right: "left",
        } satisfies Record<Side, Side>;
        consider(opposite[side], centerAt(edge - offset), true);
        if (bestCost === 0) {
          break;
        }
      }
      if (bestCost === 0) {
        break;
      }
    }
    if (best) {
      pins.push(best);
    }
  }
  return pins;
}
