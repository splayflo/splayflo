import { del, keys } from "idb-keyval";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { getLlmHistoryStore } from "./getLlmHistoryStore";

export async function deleteCanvasLlmHistories(
  canvasId: string
): Promise<void> {
  const store = getLlmHistoryStore();
  const prefix = llmHistoryKey(canvasId, "");
  const matchingKeys = (await keys(store)).filter(
    (key): key is string => typeof key === "string" && key.startsWith(prefix)
  );
  await Promise.all(matchingKeys.map((key) => del(key, store)));
}
