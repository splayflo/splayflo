import type { Matrix3 } from "./types";

function degrees(sine: number): number {
  return (Math.asin(Math.max(-1, Math.min(1, sine))) * 180) / Math.PI;
}

/** How far the phone has turned since the start pose, about its own x and y axes, in degrees. */
export function turnSince(
  start: Matrix3,
  now: Matrix3
): { x: number; y: number } {
  // rel = transpose(start) * now
  const rel = (i: number, j: number) =>
    start[0][i] * now[0][j] + start[1][i] * now[1][j] + start[2][i] * now[2][j];
  return {
    x: degrees((rel(2, 1) - rel(1, 2)) / 2),
    y: degrees((rel(0, 2) - rel(2, 0)) / 2),
  };
}
