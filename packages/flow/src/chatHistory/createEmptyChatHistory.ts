import { FLOW_CHAT_HISTORY_SCHEMA_VERSION } from "./constants";
import type { FlowChatHistoryRecord } from "./types";

export function createEmptyChatHistory(
  canvasId: string,
  nodeId: string,
  now: number
): FlowChatHistoryRecord {
  return {
    schemaVersion: FLOW_CHAT_HISTORY_SCHEMA_VERSION,
    canvasId,
    nodeId,
    selectedVersionId: null,
    nextVersionNumber: 1,
    updatedAt: now,
    versions: [],
  };
}
