import {
  chatHistoryDocId,
  type HistoryDocKind,
  llmHistoryDocId,
  textHistoryDocId,
} from "@splayflo/sync";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { isReadableHistoryRecord } from "@/storage/local/histories/isReadableHistoryRecord";
import type { AdoptInput } from "@/storage/types";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";

export type AdoptedHistory = {
  docId: string;
  docKind: HistoryDocKind;
  record:
    | FlowLlmHistoryRecord
    | FlowTextEditorHistoryRecord
    | FlowChatHistoryRecord;
  /** The node id it is keyed under. */
  nodeId: string;
};

/**
 * An adoption's history records (sync spec §7, "Adopting a canvas"), each
 * with the document it is written to: LLM records, then text, then chat,
 * each kind in key order. A record is checked as a live copy
 * reads it back (`readHistoryRecord`: the kind's validator, its `canvasId`
 * the adopted canvas's, its `nodeId` its key); one that fails throws,
 * naming it, since written it would read unreadable on every device.
 */
export function adoptedHistories(
  canvasId: string,
  histories: AdoptInput["histories"]
): AdoptedHistory[] {
  const checked = [
    ...Object.entries(histories.llm).map(([nodeId, record]) => ({
      adopted: {
        docId: llmHistoryDocId(canvasId, nodeId),
        docKind: "llm",
        record,
        nodeId,
      } satisfies AdoptedHistory,
      valid: isReadableHistoryRecord("llm", record, canvasId, nodeId),
    })),
    ...Object.entries(histories.textEditor).map(([nodeId, record]) => ({
      adopted: {
        docId: textHistoryDocId(canvasId, nodeId),
        docKind: "text",
        record,
        nodeId,
      } satisfies AdoptedHistory,
      valid: isReadableHistoryRecord("textEditor", record, canvasId, nodeId),
    })),
    ...Object.entries(histories.chat).map(([nodeId, record]) => ({
      adopted: {
        docId: chatHistoryDocId(canvasId, nodeId),
        docKind: "chat",
        record,
        nodeId,
      } satisfies AdoptedHistory,
      valid: isReadableHistoryRecord("chat", record, canvasId, nodeId),
    })),
  ];
  for (const { adopted, valid } of checked) {
    const { docKind, nodeId } = adopted;
    if (!valid) {
      throw new Error(
        `The ${docKind} history record under node ${nodeId} is not one of canvas ${canvasId}'s: written, every device would read it unreadable`
      );
    }
  }
  return checked.map(({ adopted }) => adopted);
}
