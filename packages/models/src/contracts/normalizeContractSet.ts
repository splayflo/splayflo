/** Set order is declarative; duplicates are declaration errors, not deduplicated. */
export function normalizeContractSet<T extends string | number | boolean>(
  values: readonly T[]
): T[] {
  if (
    new Set(values).size !== values.length ||
    values.some((value) => typeof value !== typeof values[0]) ||
    values.some((value) => typeof value === "number" && !Number.isFinite(value))
  ) {
    throw new Error("Contract sets require unique, same-type finite entries");
  }
  return [...values].sort((left, right) => {
    if (typeof left === "number" && typeof right === "number") {
      return left - right;
    }
    return left < right ? -1 : left > right ? 1 : 0;
  });
}
