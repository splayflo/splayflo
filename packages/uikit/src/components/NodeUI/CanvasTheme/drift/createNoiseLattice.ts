import { mulberry32 } from "@/components/NodeUI/CanvasTheme/mulberry32";

/** Unit gradients on a `period × period` grid that wraps at its edges. */
export type NoiseLattice = {
  period: number;
  gx: Float32Array;
  gy: Float32Array;
};

/**
 * Gradients for one octave of periodic gradient noise.
 *
 * The grid wraps, so noise sampled from it repeats exactly once per tile and a
 * tile drawn as a pattern has no seam.
 */
export function createNoiseLattice(period: number, seed: number): NoiseLattice {
  const random = mulberry32(seed);
  const gx = new Float32Array(period * period);
  const gy = new Float32Array(period * period);
  for (let index = 0; index < period * period; index++) {
    const angle = random() * Math.PI * 2;
    gx[index] = Math.cos(angle);
    gy[index] = Math.sin(angle);
  }
  return { period, gx, gy };
}
