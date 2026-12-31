import { atom } from "nanostores";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";

export const $flowChatHistories = atom<Record<string, FlowChatHistoryRecord>>(
  {}
);

export function flowChatHistoryFor(
  canvasId: string,
  nodeId: string
): FlowChatHistoryRecord | null {
  return $flowChatHistories.get()[chatHistoryKey(canvasId, nodeId)] ?? null;
}

/** Internal: storage only. */
export function publishFlowChatHistory(record: FlowChatHistoryRecord): void {
  $flowChatHistories.set({
    ...$flowChatHistories.get(),
    [chatHistoryKey(record.canvasId, record.nodeId)]: record,
  });
}

export function clearFlowChatHistory(canvasId: string, nodeId: string): void {
  const next = { ...$flowChatHistories.get() };
  delete next[chatHistoryKey(canvasId, nodeId)];
  $flowChatHistories.set(next);
}

export function resetFlowChatHistories(): void {
  $flowChatHistories.set({});
}
