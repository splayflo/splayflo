import { del } from "idb-keyval";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { getChatHistoryStore } from "./getChatHistoryStore";

export async function deleteChatHistory(
  canvasId: string,
  nodeId: string
): Promise<void> {
  await del(chatHistoryKey(canvasId, nodeId), getChatHistoryStore());
}
