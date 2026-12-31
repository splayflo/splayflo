import type { Point } from "@/utils/bezier";

const MIN_RADIUS = 0.5;

/** Trim trailing zeros so path strings compare cleanly in tests and diffs. */
function n2(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Draw-time only: turn a routed polyline into an SVG path with rounded corners.
 * This is a sibling of the router, not a stage of it — `routeAll` returns points
 * and this decides how they look.
 *
 * The radius is clamped per corner to half the shorter adjacent segment, so a
 * short jog degrades to a sharp corner rather than overshooting its neighbours.
 */
export function roundedPath(points: Point[], radius: number): string {
  if (points.length < 2) {
    return "";
  }

  let d = `M${n2(points[0].x)},${n2(points[0].y)}`;

  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const p = points[i];
    const b = points[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y);
    const lb = Math.hypot(b.x - p.x, b.y - p.y);
    const r = Math.min(radius, la / 2, lb / 2);

    if (r < MIN_RADIUS || la === 0 || lb === 0) {
      d += ` L${n2(p.x)},${n2(p.y)}`;
      continue;
    }

    const ax = p.x + ((a.x - p.x) / la) * r;
    const ay = p.y + ((a.y - p.y) / la) * r;
    const bx = p.x + ((b.x - p.x) / lb) * r;
    const by = p.y + ((b.y - p.y) / lb) * r;

    d += ` L${n2(ax)},${n2(ay)} Q${n2(p.x)},${n2(p.y)} ${n2(bx)},${n2(by)}`;
  }

  const last = points.at(-1);

  return last ? `${d} L${n2(last.x)},${n2(last.y)}` : d;
}
