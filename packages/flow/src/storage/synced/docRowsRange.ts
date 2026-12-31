/**
 * The keys of one document's rows, `[docId, rowKey]` for every `rowKey`. A
 * key array sorts after a key string, so `[docId, []]` ends the range, and
 * a document whose id merely starts with `docId` is outside it.
 */
export function docRowsRange(docId: string): IDBKeyRange {
  return IDBKeyRange.bound([docId], [docId, []]);
}
