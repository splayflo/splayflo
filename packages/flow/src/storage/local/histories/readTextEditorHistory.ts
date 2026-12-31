import { get } from "idb-keyval";
import type { Read } from "@/storage/types";
import { isFlowTextEditorHistoryRecord } from "@/textEditorHistory/isFlowTextEditorHistoryRecord";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";
import { describeUnreadableHistory } from "./describeUnreadableHistory";
import { getTextEditorHistoryStore } from "./getTextEditorHistoryStore";

/** The stored record: absent, present, or unreadable with the reason (D12). */
export async function readTextEditorHistory(
  canvasId: string,
  nodeId: string
): Promise<Read<FlowTextEditorHistoryRecord>> {
  const value: unknown = await get(
    textEditorHistoryKey(canvasId, nodeId),
    getTextEditorHistoryStore()
  );
  if (value === undefined) {
    return { kind: "absent" };
  }
  if (
    isFlowTextEditorHistoryRecord(value) &&
    value.canvasId === canvasId &&
    value.nodeId === nodeId
  ) {
    return { kind: "present", value };
  }
  return {
    kind: "unreadable",
    reason: describeUnreadableHistory("textEditor", value, canvasId, nodeId),
  };
}
