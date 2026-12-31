const BINS = 4096;

/**
 * Remaps `values` so their distribution follows `quantiles` — pairs of
 * `[percentile, value]`, percentiles ascending from 0 to 100 — keeping every
 * value's rank, or reversing it when the values fall. A histogram stands in
 * for a sort, so this is linear in the length.
 */
export function matchQuantiles(
  values: Float32Array,
  quantiles: readonly (readonly [number, number])[]
): Float32Array {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const span = max - min || 1;
  const counts = new Uint32Array(BINS);
  for (const value of values) {
    counts[Math.min(BINS - 1, Math.floor(((value - min) / span) * BINS))]++;
  }
  const below = new Float64Array(BINS);
  for (let bin = 1; bin < BINS; bin++) {
    below[bin] = (below[bin - 1] ?? 0) + (counts[bin - 1] ?? 0);
  }
  const out = new Float32Array(values.length);
  for (let index = 0; index < values.length; index++) {
    const position = (((values[index] ?? 0) - min) / span) * BINS;
    const bin = Math.min(BINS - 1, Math.floor(position));
    const within = Math.min(1, position - bin);
    const percentile =
      (((below[bin] ?? 0) + within * (counts[bin] ?? 0)) / values.length) * 100;
    out[index] = interpolate(quantiles, percentile);
  }
  return out;
}

function interpolate(
  quantiles: readonly (readonly [number, number])[],
  percentile: number
): number {
  for (let index = 1; index < quantiles.length; index++) {
    const upper = quantiles[index];
    const lower = quantiles[index - 1];
    if (upper && lower && percentile <= upper[0]) {
      const t = (percentile - lower[0]) / (upper[0] - lower[0] || 1);
      return lower[1] + (upper[1] - lower[1]) * Math.max(0, t);
    }
  }
  return quantiles.at(-1)?.[1] ?? 0;
}
