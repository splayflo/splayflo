import { getBezierPath, Position } from "@xyflow/react";
import type { Point } from "@/utils/bezier";
import type { WireBand } from "./types";

/** Horizontal tangents at each tie keep individual lanes parallel through it. */
export function curvedBandPath(
  from: Point,
  to: Point,
  bands: readonly WireBand[]
): string {
  const points = [
    from,
    ...bands.map((band) => ({ x: band.x, y: band.y + band.offset })),
    to,
  ];
  let path = "";
  for (let i = 1; i < points.length; i += 1) {
    const start = points[i - 1];
    const end = points[i];
    if (!(start && end)) {
      continue;
    }
    const [leg] = getBezierPath({
      sourceX: start.x,
      sourceY: start.y,
      targetX: end.x,
      targetY: end.y,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    });
    path += i === 1 ? leg : leg.replace(/^M[^C]+/, "");
  }
  return path;
}
