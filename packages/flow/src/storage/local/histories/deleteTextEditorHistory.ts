import { del } from "idb-keyval";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";

export async function deleteTextEditorHistory(
  canvasId: string,
  nodeId: string
): Promise<void> {
  await del(
    textEditorHistoryKey(canvasId, nodeId),
    getTextEditorHistoryStore()
  );
}
