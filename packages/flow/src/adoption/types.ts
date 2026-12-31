import type { FlowCanvasSnapshot } from "@/canvases/types";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { HistoryKind } from "@/storage/types";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";

/**
 * A canvas's history records as stored, keyed by node id and not yet
 * validated: what `legacy.moveOut` hands over (`LegacyCanvas.records`) and
 * what an import reads from its manifest (sync spec §7, §12).
 */
export type RawHistoryRecords = {
  llm: Record<string, unknown>;
  textEditor: Record<string, unknown>;
  chat: Record<string, unknown>;
};

/** What `prepareCanvasForAdoption` answers (sync spec §7). */
export type PreparedCanvas = {
  snapshot: FlowCanvasSnapshot;
  /** Keyed by node id, each passing today's validators. */
  histories: {
    llm: Record<string, FlowLlmHistoryRecord>;
    textEditor: Record<string, FlowTextEditorHistoryRecord>;
    chat: Record<string, FlowChatHistoryRecord>;
  };
  /** Records today's validators refuse, by kind and node id: not carried. */
  unreadable: { kind: HistoryKind; nodeId: string }[];
};
