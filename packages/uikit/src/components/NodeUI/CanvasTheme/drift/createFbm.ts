import { createNoiseLattice, type NoiseLattice } from "./createNoiseLattice";

/** Octaves of periodic gradient noise, broadest first, with their weights. */
export type Fbm = {
  lattices: readonly NoiseLattice[];
  weights: readonly number[];
};

/**
 * Each octave doubles the lattice of the one before, so every octave still
 * wraps once per tile and their sum does too.
 */
export function createFbm({
  period,
  octaves,
  persistence,
  seed,
}: {
  period: number;
  octaves: number;
  persistence: number;
  seed: number;
}): Fbm {
  const lattices: NoiseLattice[] = [];
  const weights: number[] = [];
  let weight = 1;
  for (let octave = 0; octave < octaves; octave++) {
    lattices.push(
      createNoiseLattice(period * 2 ** octave, seed + octave * 7919)
    );
    weights.push(weight);
    weight *= persistence;
  }
  return { lattices, weights };
}
