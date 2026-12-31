import { atom } from "nanostores";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";

export const $flowLlmHistories = atom<Record<string, FlowLlmHistoryRecord>>({});

export function flowLlmHistoryFor(
  canvasId: string,
  nodeId: string
): FlowLlmHistoryRecord | null {
  return $flowLlmHistories.get()[llmHistoryKey(canvasId, nodeId)] ?? null;
}

export function publishFlowLlmHistory(record: FlowLlmHistoryRecord): void {
  $flowLlmHistories.set({
    ...$flowLlmHistories.get(),
    [llmHistoryKey(record.canvasId, record.nodeId)]: record,
  });
}

export function clearFlowLlmHistory(canvasId: string, nodeId: string): void {
  const next = { ...$flowLlmHistories.get() };
  delete next[llmHistoryKey(canvasId, nodeId)];
  $flowLlmHistories.set(next);
}

export function resetFlowLlmHistories(): void {
  $flowLlmHistories.set({});
}
