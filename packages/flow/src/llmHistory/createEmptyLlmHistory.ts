import { FLOW_LLM_HISTORY_SCHEMA_VERSION } from "./constants";
import type { FlowLlmHistoryRecord } from "./types";

export function createEmptyLlmHistory(
  canvasId: string,
  nodeId: string,
  updatedAt: number
): FlowLlmHistoryRecord {
  return {
    schemaVersion: FLOW_LLM_HISTORY_SCHEMA_VERSION,
    canvasId,
    nodeId,
    versions: [],
    selectedVersionId: null,
    nextVersionNumber: 1,
    updatedAt,
  };
}
