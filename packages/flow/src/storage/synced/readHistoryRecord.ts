import {
  HISTORY_FIELDS,
  HISTORY_VERSIONS,
  type HistoryDocKind,
  readHistoryDoc,
} from "@splayflo/sync";
import type * as Y from "yjs";
import { isFlowChatHistoryRecord } from "@/chatHistory/isFlowChatHistoryRecord";
import { isFlowLlmHistoryRecord } from "@/llmHistory/isFlowLlmHistoryRecord";
import { describeUnreadableHistory } from "@/storage/local/histories/describeUnreadableHistory";
import type { HistoryKind, HistoryRecordOf, Read } from "@/storage/types";
import { isFlowTextEditorHistoryRecord } from "@/textEditorHistory/isFlowTextEditorHistoryRecord";
import { errorText } from "@/utils/errorText";

type HistoryReader<K extends HistoryKind> = {
  docKind: HistoryDocKind;
  isRecord: (value: unknown) => value is HistoryRecordOf<K>;
};

/** One entry per kind, so `READERS[kind]` is typed by the kind it reads. */
const READERS: { [K in HistoryKind]: HistoryReader<K> } = {
  llm: { docKind: "llm", isRecord: isFlowLlmHistoryRecord },
  textEditor: { docKind: "text", isRecord: isFlowTextEditorHistoryRecord },
  chat: { docKind: "chat", isRecord: isFlowChatHistoryRecord },
};

/**
 * A history document read as flow's record (sync spec §2, §7 "Histories"):
 * absent while the document holds nothing (neither a plain field nor a
 * version: no rows, as a live copy cannot tell an empty document from one
 * with no rows), else `readHistoryDoc` narrowed with the local kind's
 * validators and the canvas and node it belongs to. A read that throws is
 * unreadable with its message; a record the validators refuse, with the
 * local kind's reason (`describeUnreadableHistory`). Never writes.
 */
export function readHistoryRecord<K extends HistoryKind>(
  doc: Y.Doc,
  kind: K,
  canvasId: string,
  nodeId: string
): Read<HistoryRecordOf<K>> {
  if (
    doc.getMap<unknown>(HISTORY_FIELDS).size === 0 &&
    doc.getMap<unknown>(HISTORY_VERSIONS).size === 0
  ) {
    return { kind: "absent" };
  }
  const reader = READERS[kind];
  let record: unknown;
  try {
    record = readHistoryDoc(doc, reader.docKind);
  } catch (error) {
    return { kind: "unreadable", reason: errorText(error) };
  }
  if (
    reader.isRecord(record) &&
    record.canvasId === canvasId &&
    record.nodeId === nodeId
  ) {
    return { kind: "present", value: record };
  }
  return {
    kind: "unreadable",
    reason: describeUnreadableHistory(kind, record, canvasId, nodeId),
  };
}
