import { set } from "idb-keyval";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";

export async function writeTextEditorHistory(
  record: FlowTextEditorHistoryRecord
): Promise<void> {
  await set(
    textEditorHistoryKey(record.canvasId, record.nodeId),
    record,
    getTextEditorHistoryStore()
  );
}
