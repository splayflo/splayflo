import { atom } from "nanostores";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";

export const $flowTextEditorHistories = atom<
  Record<string, FlowTextEditorHistoryRecord>
>({});

export function flowTextEditorHistoryFor(
  canvasId: string,
  nodeId: string
): FlowTextEditorHistoryRecord | null {
  return (
    $flowTextEditorHistories.get()[textEditorHistoryKey(canvasId, nodeId)] ??
    null
  );
}

export function publishFlowTextEditorHistory(
  record: FlowTextEditorHistoryRecord
): void {
  $flowTextEditorHistories.set({
    ...$flowTextEditorHistories.get(),
    [textEditorHistoryKey(record.canvasId, record.nodeId)]: record,
  });
}

export function clearFlowTextEditorHistory(
  canvasId: string,
  nodeId: string
): void {
  const next = { ...$flowTextEditorHistories.get() };
  delete next[textEditorHistoryKey(canvasId, nodeId)];
  $flowTextEditorHistories.set(next);
}

export function resetFlowTextEditorHistories(): void {
  $flowTextEditorHistories.set({});
}
