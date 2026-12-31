/**
 * The lowest and highest position each member can take while every
 * constraint `x[j] - x[i] >= gap` (`i` in `before[j]`, `i < j`) and every
 * bound holds. Null when no placement exists. Both envelopes keep the spacing
 * themselves, so clamping any spaced placement into them keeps it spaced.
 */
export function spacingEnvelope(
  bounds: { lo: number; hi: number }[],
  before: number[][],
  gap: number
): { lo: number[]; hi: number[] } | null {
  const lo = bounds.map((b) => b.lo);
  const hi = bounds.map((b) => b.hi);

  for (let j = 0; j < lo.length; j++) {
    for (const i of before[j]) {
      lo[j] = Math.max(lo[j], lo[i] + gap);
    }
  }

  for (let j = hi.length - 1; j >= 0; j--) {
    for (const i of before[j]) {
      hi[i] = Math.min(hi[i], hi[j] - gap);
    }
  }

  for (let k = 0; k < lo.length; k++) {
    if (lo[k] > hi[k] + 1e-9) {
      return null;
    }
  }

  return { lo, hi };
}
