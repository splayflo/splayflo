import type { FlowLlmHistoryRecord } from "./types";

/**
 * Removes one version. Numbers never shift, so the record keeps the gap and
 * `nextVersionNumber` stays where it is. When the removed version was the
 * selected one, the cursor falls to the next older version, then to the next
 * newer one, then to nothing.
 */
export function deleteLlmHistoryVersion(
  record: FlowLlmHistoryRecord,
  versionId: string,
  updatedAt: number
): FlowLlmHistoryRecord {
  const change = planOutputRemoval(
    record.versions,
    record.selectedVersionId,
    versionId
  );
  if (!change) {
    return record;
  }
  return {
    ...record,
    versions: record.versions.filter((v) => v.id !== versionId),
    selectedVersionId: change.selectedVersionId,
    updatedAt,
  };
}

/** The visible cursor falls to the next older take, then to the next newer. */
export function planOutputRemoval(
  versions: readonly { id: string }[],
  selected: string | null,
  version: string
) {
  const i = versions.findIndex((v) => v.id === version);
  if (i < 0) {
    return null;
  }
  return {
    selectedVersionId:
      selected === version
        ? (versions[i + 1]?.id ?? versions[i - 1]?.id ?? null)
        : selected,
  };
}
