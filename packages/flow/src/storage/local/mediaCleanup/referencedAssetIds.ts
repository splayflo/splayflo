import type { StoredHistoryReferences, StoredReferences } from "./types";

/**
 * Every asset id a stored snapshot or history record refers to, except the
 * records step 2 of the pass deleted: their media is unreferenced from now.
 */
export function referencedAssetIds(
  references: StoredReferences,
  dropped: readonly StoredHistoryReferences[]
): Set<string> {
  const gone = new Set(dropped);
  const referenced = new Set<string>();
  for (const ids of references.snapshots.values()) {
    for (const id of ids) {
      referenced.add(id);
    }
  }
  for (const record of references.histories) {
    if (gone.has(record)) {
      continue;
    }
    for (const id of record.references) {
      referenced.add(id);
    }
  }
  return referenced;
}
