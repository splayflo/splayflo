import { get } from "idb-keyval";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { isFlowChatHistoryRecord } from "@/chatHistory/isFlowChatHistoryRecord";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import type { Read } from "@/storage/types";
import { describeUnreadableHistory } from "./describeUnreadableHistory";
import { getChatHistoryStore } from "./getChatHistoryStore";

/** The stored record: absent, present, or unreadable with the reason (D12). */
export async function readChatHistory(
  canvasId: string,
  nodeId: string
): Promise<Read<FlowChatHistoryRecord>> {
  const value: unknown = await get(
    chatHistoryKey(canvasId, nodeId),
    getChatHistoryStore()
  );
  if (value === undefined) {
    return { kind: "absent" };
  }
  if (
    isFlowChatHistoryRecord(value) &&
    value.canvasId === canvasId &&
    value.nodeId === nodeId
  ) {
    return { kind: "present", value };
  }
  return {
    kind: "unreadable",
    reason: describeUnreadableHistory("chat", value, canvasId, nodeId),
  };
}
