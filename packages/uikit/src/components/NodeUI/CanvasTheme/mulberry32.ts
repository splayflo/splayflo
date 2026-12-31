/**
 * Seeded PRNG returning values in [0, 1).
 *
 * Deliberately not an LCG. The star field draws four values per star, so the
 * x-coordinates are every 4th output, and a subsampled LCG is another LCG with
 * multiplier `a**4 mod 2**32` — a generator with no guarantee of the base one's
 * spectral quality. Mulberry32 avalanches its state before output, so
 * subsequences stay decorrelated by construction.
 *
 * Note this was **not** the cause of the visible star columns; that was tile
 * repetition, fixed by per-layer `tileSize` in STAR_LAYERS. Measured against
 * the old LCG at our sample sizes the difference was within noise (lag-1
 * correlation −0.157 vs −0.009 at n=133, where the standard error is ~0.087).
 * This is cheap insurance for a generator we subsample, not a bug fix.
 */
export function mulberry32(seed: number): () => number {
  // biome-ignore lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing.
  let state = seed >>> 0;
  return () => {
    /* biome-ignore-start lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing. */
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    /* biome-ignore-end lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing. */
  };
}
