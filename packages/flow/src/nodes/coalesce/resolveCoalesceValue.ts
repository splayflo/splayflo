/**
 * Presence rule for the coalesce node. `undefined` — and only `undefined` —
 * means a source did not resolve. Every other payload is a value the upstream
 * actually produced.
 */
export function resolveCoalesceValue(
  primary: unknown,
  fallback: unknown
): unknown {
  return primary === undefined ? fallback : primary;
}
