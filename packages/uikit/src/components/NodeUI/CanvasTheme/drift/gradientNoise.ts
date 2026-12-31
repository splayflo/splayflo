import type { NoiseLattice } from "./createNoiseLattice";

/**
 * Gradient noise at `(u, v)`, in tile units: one tile is `[0, 1)` on each
 * axis, and any other value wraps onto it. The result lies in about ±0.7.
 */
export function gradientNoise(lattice: NoiseLattice, u: number, v: number) {
  const { period, gx, gy } = lattice;
  const x = (u - Math.floor(u)) * period;
  const y = (v - Math.floor(v)) * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const x1 = x0 + 1 === period ? 0 : x0 + 1;
  const row0 = y0 * period;
  const row1 = (y0 + 1 === period ? 0 : y0 + 1) * period;
  const n00 = (gx[row0 + x0] ?? 0) * fx + (gy[row0 + x0] ?? 0) * fy;
  const n10 = (gx[row0 + x1] ?? 0) * (fx - 1) + (gy[row0 + x1] ?? 0) * fy;
  const n01 = (gx[row1 + x0] ?? 0) * fx + (gy[row1 + x0] ?? 0) * (fy - 1);
  const n11 = (gx[row1 + x1] ?? 0) * (fx - 1) + (gy[row1 + x1] ?? 0) * (fy - 1);
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const top = n00 + (n10 - n00) * sx;
  const bottom = n01 + (n11 - n01) * sx;
  return top + (bottom - top) * sy;
}
