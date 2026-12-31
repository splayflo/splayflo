/**
 * Narrows a record to the given keys, omitting keys with no entry.
 *
 * Used to slice the whole-record flow stores down to the entries a node
 * actually reads, so unrelated nodes' updates do not re-render it.
 */
export function pickRecordKeys<TValue>(
  record: Readonly<Record<string, TValue>>,
  keys: readonly string[]
): Record<string, TValue> {
  const picked: Record<string, TValue> = {};
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined) {
      picked[key] = value;
    }
  }
  return picked;
}
