import { del } from "idb-keyval";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { getLlmHistoryStore } from "./getLlmHistoryStore";

export async function deleteLlmHistory(
  canvasId: string,
  nodeId: string
): Promise<void> {
  await del(llmHistoryKey(canvasId, nodeId), getLlmHistoryStore());
}
