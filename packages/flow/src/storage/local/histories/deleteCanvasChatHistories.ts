import { del, keys } from "idb-keyval";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { getChatHistoryStore } from "./getChatHistoryStore";

export async function deleteCanvasChatHistories(
  canvasId: string
): Promise<void> {
  const store = getChatHistoryStore();
  const prefix = chatHistoryKey(canvasId, "");
  const matchingKeys = (await keys(store)).filter(
    (key): key is string => typeof key === "string" && key.startsWith(prefix)
  );
  await Promise.all(matchingKeys.map((key) => del(key, store)));
}
