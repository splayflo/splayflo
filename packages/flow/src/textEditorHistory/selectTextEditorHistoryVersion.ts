import type { FlowTextEditorHistoryRecord } from "./types";

export function selectTextEditorHistoryVersion(
  record: FlowTextEditorHistoryRecord,
  versionId: string,
  updatedAt: number
): FlowTextEditorHistoryRecord {
  if (record.selectedVersionId === versionId) {
    return record;
  }
  if (!record.versions.some((version) => version.id === versionId)) {
    return record;
  }
  return { ...record, selectedVersionId: versionId, updatedAt };
}
