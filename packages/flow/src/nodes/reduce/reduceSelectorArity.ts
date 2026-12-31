import type { ReduceSelectorKind } from "./types";

/**
 * Arity comes from the selector kind, never from how many items matched, so
 * `reduce-out`'s datatype is stable at wire-validation time.
 */
export function reduceSelectorArity(kind: ReduceSelectorKind): "one" | "many" {
  return kind === "newestN" || kind === "all" ? "many" : "one";
}
