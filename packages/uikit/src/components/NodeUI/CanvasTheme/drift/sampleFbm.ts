import type { Fbm } from "./createFbm";
import { gradientNoise } from "./gradientNoise";

/** The weighted sum of an fBm's octaves at `(u, v)`, in tile units. */
export function sampleFbm(fbm: Fbm, u: number, v: number): number {
  let sum = 0;
  for (let octave = 0; octave < fbm.lattices.length; octave++) {
    const lattice = fbm.lattices[octave];
    if (lattice) {
      sum += (fbm.weights[octave] ?? 0) * gradientNoise(lattice, u, v);
    }
  }
  return sum;
}
