import { get } from "idb-keyval";
import { isFlowLlmHistoryRecord } from "@/llmHistory/isFlowLlmHistoryRecord";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { Read } from "@/storage/types";
import { describeUnreadableHistory } from "./describeUnreadableHistory";
import { getLlmHistoryStore } from "./getLlmHistoryStore";

/** The stored record: absent, present, or unreadable with the reason (D12). */
export async function readLlmHistory(
  canvasId: string,
  nodeId: string
): Promise<Read<FlowLlmHistoryRecord>> {
  const value: unknown = await get(
    llmHistoryKey(canvasId, nodeId),
    getLlmHistoryStore()
  );
  if (value === undefined) {
    return { kind: "absent" };
  }
  if (
    isFlowLlmHistoryRecord(value) &&
    value.canvasId === canvasId &&
    value.nodeId === nodeId
  ) {
    return { kind: "present", value };
  }
  return {
    kind: "unreadable",
    reason: describeUnreadableHistory("llm", value, canvasId, nodeId),
  };
}
