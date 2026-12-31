export type MuseReduceOutput = {
  /**
   * One entry per materialized item. A "one"-arity reduce stores a bare value
   * and yields exactly one entry; a "many"-arity reduce stores an array and
   * yields one entry per element.
   */
  values: readonly unknown[];
  /** The element datatype the reduce recorded at run time, if it has run. */
  datatype: string | null;
};

/**
 * Reads a reduce node's materialized output off its own `data`. Reduce writes
 * `{ value, datatype, count }` from an effect (and its runner, for cascades),
 * because `resolveSourcePayload` has no graph access and cannot re-derive it.
 */
export function museReadReduceOutput(
  data: Record<string, unknown>
): MuseReduceOutput {
  const datatype = typeof data.datatype === "string" ? data.datatype : null;
  const value = data.value;
  if (value === undefined || value === null) {
    return { values: [], datatype };
  }
  return {
    values: Array.isArray(value) ? value : [value],
    datatype,
  };
}
