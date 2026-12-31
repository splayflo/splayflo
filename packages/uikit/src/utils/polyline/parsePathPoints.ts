import type { Point } from "@/utils/bezier";

const DEFAULT_CURVE_STEPS = 6;

function quadraticAt(a: Point, c: Point, b: Point, u: number): Point {
  const m = 1 - u;

  return {
    x: m * m * a.x + 2 * m * u * c.x + u * u * b.x,
    y: m * m * a.y + 2 * m * u * c.y + u * u * b.y,
  };
}

function cubicAt(a: Point, c1: Point, c2: Point, b: Point, u: number): Point {
  const m = 1 - u;

  return {
    x:
      m * m * m * a.x +
      3 * m * m * u * c1.x +
      3 * m * u * u * c2.x +
      u * u * u * b.x,
    y:
      m * m * m * a.y +
      3 * m * m * u * c1.y +
      3 * m * u * u * c2.y +
      u * u * u * b.y,
  };
}

/**
 * Flatten the DRAWN path into points: `M`/`L`/`Q` as `roundedPath` emits it,
 * and `C` as `getBezierPath` emits it for curved wires. Both shapes reach here
 * — the slice gesture reads whatever the renderer put in the DOM, and which of
 * the two that is depends on the edge style the user picked.
 *
 * Sampling the sharp polyline instead would put the true path a few pixels off
 * at every rounded corner, and a slice aimed at a corner would miss. The badge
 * survives either way (20px along, on the stub, before the first corner); slice
 * and the delete midpoint do not.
 */
export function parsePathPoints(
  d: string,
  curveSteps: number = DEFAULT_CURVE_STEPS
): Point[] {
  const tokens = d.match(/[MLQC][^MLQC]*/g);

  if (!tokens) {
    return [];
  }

  const out: Point[] = [];
  let cursor: Point | null = null;

  for (const token of tokens) {
    const cmd = token[0];
    const nums = token
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .filter((v) => v.length > 0)
      .map(Number);

    if (nums.some(Number.isNaN)) {
      return [];
    }

    if (cmd === "M" && nums.length >= 2) {
      cursor = { x: nums[0], y: nums[1] };
      out.push(cursor);
    } else if (cmd === "L" && nums.length >= 2) {
      cursor = { x: nums[0], y: nums[1] };
      out.push(cursor);
    } else if (cmd === "Q" && nums.length >= 4 && cursor) {
      const control = { x: nums[0], y: nums[1] };
      const end = { x: nums[2], y: nums[3] };

      for (let k = 1; k <= curveSteps; k++) {
        out.push(quadraticAt(cursor, control, end, k / curveSteps));
      }

      cursor = end;
    } else if (cmd === "C" && nums.length >= 6 && cursor) {
      const control1 = { x: nums[0], y: nums[1] };
      const control2 = { x: nums[2], y: nums[3] };
      const end = { x: nums[4], y: nums[5] };

      // A bezier wire is one long C spanning the whole gap, not a 10px corner,
      // so it needs more than the corner budget to stay on the curve.
      for (let k = 1; k <= curveSteps * 4; k++) {
        out.push(
          cubicAt(cursor, control1, control2, end, k / (curveSteps * 4))
        );
      }

      cursor = end;
    }
  }

  return out;
}
