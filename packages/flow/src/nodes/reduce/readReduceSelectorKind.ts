import type { ReduceSelectorKind } from "./types";

export const REDUCE_SELECTOR_KINDS: readonly ReduceSelectorKind[] = [
  "newest",
  "oldest",
  "at",
  "newestN",
  "all",
];

/**
 * Narrows persisted node data (`unknown`) to a selector kind, defaulting to
 * "newest". The single place that owns the string → kind mapping, so consumers
 * outside this package can call `reduceSelectorArity` instead of re-deriving
 * arity from raw strings.
 */
export function readReduceSelectorKind(value: unknown): ReduceSelectorKind {
  return REDUCE_SELECTOR_KINDS.find((kind) => kind === value) ?? "newest";
}
