import type { FlowLlmHistoryRecord } from "./types";

export function selectLlmHistoryVersion(
  record: FlowLlmHistoryRecord,
  versionId: string,
  updatedAt: number
): FlowLlmHistoryRecord {
  if (!record.versions.some((version) => version.id === versionId)) {
    return record;
  }
  return { ...record, selectedVersionId: versionId, updatedAt };
}
