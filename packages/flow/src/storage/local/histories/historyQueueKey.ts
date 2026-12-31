import type { HistoryKind } from "@/storage/types";

/** The record-queue key of one history record: one queue per canvas, node and kind. */
export function historyQueueKey(
  canvasId: string,
  nodeId: string,
  kind: HistoryKind
): string {
  return `${canvasId}|${nodeId}|${kind}`;
}
