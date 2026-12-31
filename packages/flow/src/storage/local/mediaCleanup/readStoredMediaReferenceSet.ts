import { readStoredMediaReferences } from "./readStoredMediaReferences";

/**
 * Every asset id a stored snapshot, listed or not, or a raw history record
 * names, read as a cleanup pass reads them (`readStoredMediaReferences`):
 * the local kind's `legacy.mediaReferences()`, which the synced kind's
 * cleanup pass keeps (sync spec §7, §11). Any failed read rejects.
 */
export async function readStoredMediaReferenceSet(
  storage: Storage
): Promise<Set<string>> {
  const { snapshots, histories } = await readStoredMediaReferences(storage);
  const references = new Set<string>();
  for (const named of [
    ...snapshots.values(),
    ...histories.map((record) => record.references),
  ]) {
    for (const assetId of named) {
      references.add(assetId);
    }
  }
  return references;
}
