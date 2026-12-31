/**
 * `data` with each of `keys` as the canvas document holds it (sync spec §10,
 * "Ledger writes read the ledger from the document"): `read(key)`'s answer,
 * or no key at all when it answers `undefined`. Every other key keeps the
 * value `data` holds. `data` itself is left as it is.
 */
export function withDocumentValues(
  data: Record<string, unknown>,
  keys: readonly string[],
  read: (key: string) => unknown
): Record<string, unknown> {
  const next = { ...data };
  for (const key of keys) {
    const value = read(key);
    if (value === undefined) {
      Reflect.deleteProperty(next, key);
    } else {
      next[key] = value;
    }
  }
  return next;
}
