/**
 * Sort ascending and collapse near-duplicates. Sorting — never node iteration
 * order — is what makes the lattice deterministic: React Flow's node array
 * order is not stable across operations.
 */
export function uniqSorted(values: number[], eps: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];

  for (const v of sorted) {
    const previous = out.at(-1);
    if (previous === undefined || Math.abs(v - previous) > eps) {
      out.push(v);
    }
  }

  return out;
}
