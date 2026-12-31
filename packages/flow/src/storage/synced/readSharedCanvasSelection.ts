import {
  CANVAS_NODES,
  type CanvasHistoryRead,
  canvasDocId,
  chatHistoryDocId,
  type HistoryDocKind,
  llmHistoryDocId,
  type NodeIncarnation,
  readHistoryDoc,
  readNodeIncarnation,
  sharedSelectionHistoryRevision,
  textHistoryDocId,
} from "@splayflo/sync";
import { SYNC_DELETED_STORE, SYNC_ROWS_STORE } from "./constants";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import { parseRowKey } from "./parseRowKey";

type SelectionCard = { nodeId: string; incarnation: NodeIncarnation };

const HISTORY_ID = {
  text: textHistoryDocId,
  llm: llmHistoryDocId,
  chat: chatHistoryDocId,
};

/** Reads the exact local cards and History revisions the owner is handing off. */
export async function readSharedCanvasSelection(
  db: IDBDatabase,
  canvasId: string,
  selection: readonly SelectionCard[]
): Promise<(SelectionCard & { historyRevision: string })[] | null> {
  const tx = db.transaction([SYNC_DELETED_STORE, SYNC_ROWS_STORE]);
  if (await isCanvasDeleted(tx, canvasId)) {
    return null;
  }
  const graph = await loadDocFromRows(tx, canvasDocId(canvasId), {
    held: true,
  });
  const { doc } = graph;
  const readHistory = async (
    kind: HistoryDocKind,
    nodeId: string
  ): Promise<CanvasHistoryRead> => {
    const history = await loadDocFromRows(
      tx,
      HISTORY_ID[kind](canvasId, nodeId),
      {
        held: true,
      }
    );
    try {
      if (
        history.waitingSince !== null ||
        history.doc.store.pendingStructs !== null ||
        history.doc.store.pendingDs !== null ||
        history.rowKeys.some((key) => parseRowKey(key)?.kind === "q")
      ) {
        return { kind: "unreadable" };
      }
      return history.rowKeys.length === 0
        ? { kind: "absent" }
        : { kind: "present", record: readHistoryDoc(history.doc, kind) };
    } finally {
      history.doc.destroy();
    }
  };
  try {
    if (
      graph.waitingSince !== null ||
      doc.store.pendingStructs !== null ||
      doc.store.pendingDs !== null ||
      graph.rowKeys.some((key) => parseRowKey(key)?.kind === "q")
    ) {
      return null;
    }
    const cards: (SelectionCard & { historyRevision: string })[] = [];
    for (const card of selection) {
      const current = readNodeIncarnation(
        doc.getMap(CANVAS_NODES).get(card.nodeId)
      );
      if (
        current?.client !== card.incarnation.client ||
        current.clock !== card.incarnation.clock
      ) {
        return null;
      }
      const [text, llm, chat] = await Promise.all([
        readHistory("text", card.nodeId),
        readHistory("llm", card.nodeId),
        readHistory("chat", card.nodeId),
      ]);
      const historyRevision = sharedSelectionHistoryRevision({
        text,
        llm,
        chat,
      });
      if (historyRevision === null) {
        return null;
      }
      cards.push({ ...card, historyRevision });
    }
    return cards;
  } finally {
    doc.destroy();
  }
}
