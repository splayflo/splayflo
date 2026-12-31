import {
  canvasDocId,
  docJson,
  HISTORY_DOC_KINDS,
  HISTORY_VERSIONS,
  type HistoryDocKind,
  isHistoryDocKind,
  LIST_CANVASES,
  LIST_DOC_ID,
  parseDocId,
  readHistoryDoc,
  type SharedCanvasManifest,
  sharedCanvasRevision,
  writeHistoryDoc,
} from "@splayflo/sync";
import * as Y from "yjs";
import { buildCanvasDoc } from "@/canvasDoc/buildCanvasDoc";
import { EDGES_MAP, NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import type { FieldClassifier } from "@/canvasDoc/types";
import { createEmptyChatHistory } from "@/chatHistory/createEmptyChatHistory";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import type { AdoptInput } from "@/storage/types";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { addCanvasListEntry } from "./addCanvasListEntry";
import { adoptedHistories } from "./adoptedHistories";
import { SYNC_DOCS_STORE } from "./constants";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { isHistoryDocId } from "./isHistoryDocId";
import { loadDocWithQueuedRows } from "./loadDocWithQueuedRows";
import { localRowKey } from "./localRowKey";
import { scratchUpdate } from "./scratchUpdate";
import type { DeviceRow, RowQueue } from "./types";
import { writeCanvasListEdited } from "./writeCanvasListEdited";

/** Where a history document's kind sorts: `HISTORY_DOC_KINDS` order (LLM, text, chat); anything else last. */
function kindRank(docId: string): number {
  const kind = parseDocId(docId)?.kind;
  return isHistoryDocKind(kind)
    ? HISTORY_DOC_KINDS.indexOf(kind)
    : HISTORY_DOC_KINDS.length;
}

/** The empty record of a history document's kind, as `replaceUnreadable` writes it. */
function emptyHistory(
  kind: HistoryDocKind,
  canvasId: string,
  nodeId: string,
  now: number
) {
  switch (kind) {
    case "llm":
      return createEmptyLlmHistory(canvasId, nodeId, now);
    case "text":
      return createEmptyTextEditorHistory(canvasId, nodeId, now);
    case "chat":
      return createEmptyChatHistory(canvasId, nodeId, now);
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled history document kind: ${_exhaustive}`);
    }
  }
}

/** Deletes every key of a document's root map, in the caller's transaction. */
function clearMap(doc: Y.Doc, name: string): void {
  const map = doc.getMap<unknown>(name);
  for (const key of [...map.keys()]) {
    map.delete(key);
  }
}

/**
 * The rows that replace a canvas (sync spec §7, "Adopting a canvas", step 1
 * for `replace`), each update computed on a scratch copy loaded as a live
 * copy would open it (`loadDocWithQueuedRows`: every row, `q:` included, then
 * its rows still in the write queue, which Replace's drain has emptied):
 * - the canvas: one transaction deleting every node and edge and adding the
 *   snapshot's (`buildCanvasDoc`); none when the copy held neither and the
 *   snapshot holds neither;
 * - every history document of the canvas this device holds
 *   (`heldCanvasHistoryDocIds`) and every one the import brings: emptied
 *   (every version deleted) and rewritten (`writeHistoryDoc`, which sets
 *   every plain field), with the import's record under its node, or else an
 *   empty record's plain fields stamped `now()`, as `replaceUnreadable`
 *   writes, so a version another device appends meanwhile still merges into
 *   a readable record;
 * - the list: the entry kept, its `editedAt` moved to `now()` and its
 *   `nodeCount` to the snapshot's; an id the list lacks gets the entry, as
 *   a new canvas's.
 * Answers one unacked `l:` row per update, keyed at `now()`: the canvas,
 * the histories (LLM, then text, then chat, each kind in id order), then
 * the list. Writes nothing. Refuses, before loading anything, a history
 * record a live copy would read unreadable (`adoptedHistories`).
 */
type ReplacementDeps = {
  db: IDBDatabase;
  queue: Pick<RowQueue, "queuedRowsFor">;
  now: () => number;
  classifier: FieldClassifier;
};

export async function replaceCanvasAdoptionRows(
  deps: ReplacementDeps,
  input: AdoptInput
): Promise<DeviceRow[]> {
  return (await prepareCanvasReplacement(deps, input)).rows;
}

export async function prepareCanvasReplacement(
  { db, queue, now, classifier }: ReplacementDeps,
  input: AdoptInput
): Promise<{ rows: DeviceRow[]; recoveryManifest?: SharedCanvasManifest }> {
  const { canvasId, snapshot } = input;
  const adopted = new Map(
    adoptedHistories(canvasId, input.histories).map((history) => [
      history.docId,
      history.record,
    ])
  );
  const updates: { docId: string; bytes: Uint8Array }[] = [];

  const canvas = await loadDocWithQueuedRows(db, queue, canvasDocId(canvasId));
  const heldElements =
    canvas.getMap<unknown>(NODES_MAP).size +
    canvas.getMap<unknown>(EDGES_MAP).size;
  if (
    input.replacementRecovery ||
    heldElements > 0 ||
    snapshot.nodes.length + snapshot.edges.length > 0
  ) {
    updates.push({
      docId: canvasDocId(canvasId),
      bytes: scratchUpdate(canvas, (doc) => {
        clearMap(doc, NODES_MAP);
        clearMap(doc, EDGES_MAP);
        buildCanvasDoc(doc, snapshot, classifier);
      }),
    });
  }
  const graph = input.replacementRecovery
    ? sharedCanvasRevision(docJson(canvas))
    : undefined;
  canvas.destroy();

  const held = await heldCanvasHistoryDocIds(
    db.transaction(SYNC_DOCS_STORE),
    canvasId
  );
  const historyDocIds = [...new Set([...held, ...adopted.keys()])].sort(
    (a, b) => kindRank(a) - kindRank(b) || (a < b ? -1 : 1)
  );
  const nodes = new Set(snapshot.nodes.map(({ id }) => id));
  const histories = new Map<string, string>();
  for (const docId of historyDocIds) {
    const parsed = parseDocId(docId);
    if (!isHistoryDocId(parsed)) {
      continue;
    }
    const record =
      adopted.get(docId) ??
      emptyHistory(parsed.kind, canvasId, parsed.nodeId, now());
    const scratch = await loadDocWithQueuedRows(db, queue, docId);
    try {
      updates.push({
        docId,
        bytes: scratchUpdate(scratch, (doc) => {
          clearMap(doc, HISTORY_VERSIONS);
          writeHistoryDoc(doc, record);
        }),
      });
      if (graph !== undefined && nodes.has(parsed.nodeId)) {
        histories.set(
          docId,
          sharedCanvasRevision(readHistoryDoc(scratch, parsed.kind))
        );
      }
    } finally {
      scratch.destroy();
    }
  }

  const list = await loadDocWithQueuedRows(db, queue, LIST_DOC_ID);
  const nodeCount = snapshot.nodes.length;
  updates.push({
    docId: LIST_DOC_ID,
    bytes: list.getMap<unknown>(LIST_CANVASES).has(canvasId)
      ? scratchUpdate(list, (doc) =>
          writeCanvasListEdited(doc, canvasId, { editedAt: now(), nodeCount })
        )
      : scratchUpdate(list, (doc) =>
          addCanvasListEntry(doc, {
            id: canvasId,
            name: input.name,
            createdAt: input.createdAt,
            editedAt: input.createdAt,
            nodeCount,
          })
        ),
  });
  const entry: unknown = list.getMap(LIST_CANVASES).get(canvasId);
  const listing =
    graph !== undefined && entry instanceof Y.Map
      ? sharedCanvasRevision(entry.toJSON())
      : undefined;
  list.destroy();
  if (graph !== undefined && listing === undefined) {
    throw new Error("Missing replacement canvas list entry");
  }
  const rows = updates.map(({ docId, bytes }) => ({
    docId,
    rowKey: localRowKey(now(), crypto.randomUUID()),
    bytes,
    acked: false,
  }));
  return graph !== undefined && listing !== undefined
    ? {
        rows,
        recoveryManifest: {
          graph,
          listing,
          histories: Object.fromEntries(histories),
        },
      }
    : { rows };
}
