import { isFlowChatHistoryRecord } from "@/chatHistory/isFlowChatHistoryRecord";
import { isFlowLlmHistoryRecord } from "@/llmHistory/isFlowLlmHistoryRecord";
import type { HistoryKind, HistoryRecordOf } from "@/storage/types";
import { isFlowTextEditorHistoryRecord } from "@/textEditorHistory/isFlowTextEditorHistoryRecord";

/** One validator per kind, so `VALIDATORS[kind]` is typed by the kind it reads. */
const VALIDATORS: {
  [K in HistoryKind]: (value: unknown) => value is HistoryRecordOf<K>;
} = {
  llm: isFlowLlmHistoryRecord,
  textEditor: isFlowTextEditorHistoryRecord,
  chat: isFlowChatHistoryRecord,
};

/**
 * Whether a stored history value reads as the local kind reads it for
 * `canvasId` and `nodeId`: today's validator of its kind, and the canvas and
 * node it names being those. A value that fails is unreadable, and
 * `describeUnreadableHistory` says why.
 */
export function isReadableHistoryRecord<K extends HistoryKind>(
  kind: K,
  value: unknown,
  canvasId: string,
  nodeId: string
): value is HistoryRecordOf<K> {
  return (
    VALIDATORS[kind](value) &&
    value.canvasId === canvasId &&
    value.nodeId === nodeId
  );
}
