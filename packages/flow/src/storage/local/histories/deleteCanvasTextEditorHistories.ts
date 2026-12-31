import { del, keys } from "idb-keyval";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";

export async function deleteCanvasTextEditorHistories(
  canvasId: string
): Promise<void> {
  const store = getTextEditorHistoryStore();
  const prefix = textEditorHistoryKey(canvasId, "");
  const matchingKeys = (await keys(store)).filter(
    (key): key is string => typeof key === "string" && key.startsWith(prefix)
  );
  await Promise.all(matchingKeys.map((key) => del(key, store)));
}
