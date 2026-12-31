import type { Replacement } from "./types";

/** Assigning a target never changes its reference or another instruction. */
export function updateReplacement(
  pairs: readonly Replacement[],
  id: string,
  patch: Partial<Omit<Replacement, "id">>
): Replacement[] {
  return pairs.map((pair) => (pair.id === id ? { ...pair, ...patch } : pair));
}
