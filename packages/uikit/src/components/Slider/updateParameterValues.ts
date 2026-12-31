/** Update one thumb while preserving ordered values and minimum spacing. */
export function updateParameterValues(
  values: readonly number[],
  index: number,
  next: number,
  options: {
    min: number;
    max: number;
    step: number;
    gap: number;
    allowedValues?: readonly number[];
    snap: boolean;
  }
): { values: number[]; index: number } {
  const { min, max, step, gap, allowedValues, snap } = options;
  let value = Math.min(max, Math.max(min, next));
  if (allowedValues?.length) {
    const candidates = allowedValues.filter(
      (candidate) => candidate >= min && candidate <= max
    );
    const first = candidates[0];
    if (first !== undefined) {
      value = candidates.reduce(
        (best, candidate) =>
          Math.abs(candidate - value) < Math.abs(best - value)
            ? candidate
            : best,
        first
      );
    }
  } else if (snap && value !== min && value !== max) {
    value = Math.min(
      max,
      Math.max(
        min,
        Number((Math.round((value - min) / step) * step + min).toPrecision(12))
      )
    );
  }
  const updated = values
    .map((previous, at) => ({
      value: at === index ? value : previous,
      moving: at === index,
    }))
    .sort((a, b) => a.value - b.value);
  if (
    updated.some(
      (candidate, at) =>
        at > 0 &&
        candidate.value - (updated[at - 1]?.value ?? candidate.value) <
          gap - 1e-10
    )
  ) {
    return { values: [...values], index };
  }
  return {
    values: updated.map((candidate) => candidate.value),
    index: updated.findIndex((candidate) => candidate.moving),
  };
}
