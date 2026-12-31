import { LATTICE_EPS } from "./constants";

/**
 * Put terminal coordinates onto the lattice exactly. Deduplication collapses a
 * socket sitting just off a box edge onto that edge, and the route then ends a
 * fraction away from the socket with a diagonal final segment. The terminal wins.
 */
export function forceExact(sorted: number[], exact: number[]): number[] {
  const out = [...sorted];

  for (const v of exact) {
    const hit = out.findIndex((c) => Math.abs(c - v) < LATTICE_EPS);

    if (hit >= 0) {
      out[hit] = v;
    } else {
      out.push(v);
    }
  }

  return out.sort((a, b) => a - b);
}
