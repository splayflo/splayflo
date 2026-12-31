import { set } from "idb-keyval";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import { getChatHistoryStore } from "./getChatHistoryStore";

export async function writeChatHistory(
  record: FlowChatHistoryRecord
): Promise<void> {
  await set(
    chatHistoryKey(record.canvasId, record.nodeId),
    record,
    getChatHistoryStore()
  );
}
