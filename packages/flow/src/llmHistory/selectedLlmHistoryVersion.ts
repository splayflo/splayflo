import type { FlowLlmHistoryRecord, FlowLlmHistoryVersion } from "./types";

export function selectedLlmHistoryVersion(
  record: FlowLlmHistoryRecord
): FlowLlmHistoryVersion | null {
  return (
    record.versions.find(
      (version) => version.id === record.selectedVersionId
    ) ?? null
  );
}
