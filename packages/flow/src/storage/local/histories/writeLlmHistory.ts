import { set } from "idb-keyval";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { getLlmHistoryStore } from "./getLlmHistoryStore";

export async function writeLlmHistory(
  record: FlowLlmHistoryRecord
): Promise<void> {
  await set(
    llmHistoryKey(record.canvasId, record.nodeId),
    record,
    getLlmHistoryStore()
  );
}
