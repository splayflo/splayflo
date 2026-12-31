import {
  canvasDocId,
  LIST_CANVASES,
  LIST_DOC_ID,
  loadDoc,
  writeHistoryDoc,
} from "@splayflo/sync";
import type { FieldClassifier } from "@/canvasDoc/types";
import { CanvasAlreadyListedError } from "@/storage/errors";
import type { AdoptInput } from "@/storage/types";
import { addCanvasListEntry } from "./addCanvasListEntry";
import { adoptedHistories } from "./adoptedHistories";
import { canvasDocUpdate } from "./canvasDocUpdate";
import { loadDocWithQueuedRows } from "./loadDocWithQueuedRows";
import { localRowKey } from "./localRowKey";
import { scratchUpdate } from "./scratchUpdate";
import type { DeviceRow, RowQueue } from "./types";

/**
 * The rows that adopt a new canvas (sync spec §7, "Adopting a canvas", step
 * 1 for `new`), each update computed on a scratch document: the canvas
 * document (`canvasDocUpdate`; none for a snapshot holding neither a node nor
 * an edge, as `create` writes none), one history document per record
 * (`writeHistoryDoc` on an empty document of its kind), and the list's
 * update, made on a scratch copy of the list loaded as a live copy would
 * open it (`loadDocWithQueuedRows`: its rows, then its rows still in the
 * write queue): the entry `{ name, createdAt, editedAt: createdAt,
 * nodeCount }`. Answers one unacked `l:` row per update, keyed at `now()`,
 * canvas first, then the histories, then the list, for one adoption batch.
 * Writes nothing. Refuses, before loading anything, a history record a live
 * copy would read unreadable (`adoptedHistories`); then an id the list
 * holds, with `CanvasAlreadyListedError` (adopting it would replace that
 * entry).
 */
export async function newCanvasAdoptionRows(
  {
    db,
    queue,
    now,
    classifier,
  }: {
    db: IDBDatabase;
    queue: Pick<RowQueue, "queuedRowsFor">;
    now: () => number;
    classifier: FieldClassifier;
  },
  input: AdoptInput
): Promise<DeviceRow[]> {
  const { canvasId, snapshot } = input;
  const histories = adoptedHistories(canvasId, input.histories);

  const list = await loadDocWithQueuedRows(db, queue, LIST_DOC_ID);
  const listUpdate = list.getMap<unknown>(LIST_CANVASES).has(canvasId)
    ? null
    : scratchUpdate(list, (doc) =>
        addCanvasListEntry(doc, {
          id: canvasId,
          name: input.name,
          createdAt: input.createdAt,
          editedAt: input.createdAt,
          nodeCount: snapshot.nodes.length,
        })
      );
  list.destroy();
  if (listUpdate === null) {
    throw new CanvasAlreadyListedError(canvasId);
  }

  const updates: { docId: string; bytes: Uint8Array }[] = [];
  const canvas = canvasDocUpdate(snapshot, classifier);
  if (canvas !== null) {
    updates.push({ docId: canvasDocId(canvasId), bytes: canvas });
  }
  for (const { docId, docKind, record } of histories) {
    const scratch = loadDoc(docKind, []);
    updates.push({
      docId,
      bytes: scratchUpdate(scratch, (doc) => writeHistoryDoc(doc, record)),
    });
    scratch.destroy();
  }
  updates.push({ docId: LIST_DOC_ID, bytes: listUpdate });
  return updates.map(({ docId, bytes }) => ({
    docId,
    rowKey: localRowKey(now(), crypto.randomUUID()),
    bytes,
    acked: false,
    // The list row can be folded with ordinary renames. The server checks
    // each replaced entry separately even when both were sent in one update.
    sharedOrigin: docId === LIST_DOC_ID ? "native" : "new_adoption",
  }));
}
