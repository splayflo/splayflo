import { FLOW_TEXT_EDITOR_HISTORY_SCHEMA_VERSION } from "./constants";
import type { FlowTextEditorHistoryRecord } from "./types";

export function createEmptyTextEditorHistory(
  canvasId: string,
  nodeId: string,
  updatedAt: number
): FlowTextEditorHistoryRecord {
  return {
    schemaVersion: FLOW_TEXT_EDITOR_HISTORY_SCHEMA_VERSION,
    canvasId,
    nodeId,
    versions: [],
    selectedVersionId: null,
    nextVersionNumber: 1,
    updatedAt,
  };
}
