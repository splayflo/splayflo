import type {
  FlowTextEditorHistoryRecord,
  FlowTextEditorVersion,
} from "./types";

export function selectedTextEditorHistoryVersion(
  record: FlowTextEditorHistoryRecord
): FlowTextEditorVersion | null {
  return (
    record.versions.find(
      (version) => version.id === record.selectedVersionId
    ) ?? null
  );
}
