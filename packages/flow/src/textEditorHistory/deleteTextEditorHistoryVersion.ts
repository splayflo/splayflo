import type { FlowTextEditorHistoryRecord } from "./types";

/**
 * Removes one version. Numbers never shift, so the record keeps the gap and
 * `nextVersionNumber` stays where it is. A version whose parent was the deleted
 * one takes the deleted version's parent, so no lineage pointer dangles. When
 * the removed version was the selected one, the cursor falls to the next older
 * version, then to the next newer one, then to nothing.
 */
export function deleteTextEditorHistoryVersion(
  record: FlowTextEditorHistoryRecord,
  versionId: string,
  updatedAt: number
): FlowTextEditorHistoryRecord {
  const index = record.versions.findIndex(
    (version) => version.id === versionId
  );
  const removed = record.versions.at(index);
  if (index === -1 || removed === undefined) {
    return record;
  }

  const versions = record.versions
    .filter((version) => version.id !== versionId)
    .map((version) =>
      version.parentVersionId === versionId
        ? { ...version, parentVersionId: removed.parentVersionId }
        : version
    );
  // After the removal, `versions[index]` is the version that followed the
  // deleted one — the next older, because the list is newest first.
  const older = versions.at(index);
  const newer = index > 0 ? versions.at(index - 1) : undefined;
  const selectedVersionId =
    record.selectedVersionId === versionId
      ? (older?.id ?? newer?.id ?? null)
      : record.selectedVersionId;

  return { ...record, versions, selectedVersionId, updatedAt };
}
