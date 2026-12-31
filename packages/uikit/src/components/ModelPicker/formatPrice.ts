const TOKENS_PER_UNIT = 1_000_000;

/** Upstream reports a negative price to mean "variable". */
export function formatPrice(pricePerToken: number): string {
  if (pricePerToken < 0) {
    return "Variable";
  }
  if (pricePerToken === 0) {
    return "—";
  }
  return `$${(pricePerToken * TOKENS_PER_UNIT).toFixed(2)}/M`;
}
