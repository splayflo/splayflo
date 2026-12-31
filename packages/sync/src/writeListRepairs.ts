import type * as Y from "yjs";
import { canvasDocId } from "./canvasDocId";
import { LIST_CANVASES, LIST_DOC_ID } from "./constants";
import { parseDocId } from "./parseDocId";
import type { ChangedKeys, WriterContext } from "./writerTypes";

/**
 * The server's writer for the list, after a device update to it was stored
 * (spec §4, row 10): each canvas whose entry the update removed is marked
 * deleted with every history of it, and each entry the update added for a
 * canvas already marked deleted is removed again. Delete wins. A key that
 * names no canvas a document id can hold (empty, or too long) is left alone:
 * marking it would make the store refuse the request, and every resend of it.
 */
export function writeListRepairs(
  context: WriterContext,
  doc: Y.Doc,
  changed: ChangedKeys
): void {
  const canvases = doc.getMap<unknown>(LIST_CANVASES);
  const readded: string[] = [];
  for (const canvasId of changed.get(canvases) ?? []) {
    if (canvasId === null || parseDocId(canvasDocId(canvasId)) === null) {
      continue;
    }
    if (!canvases.has(canvasId)) {
      context.deleteCanvas(canvasId, { removeListEntry: false });
    } else if (context.isDeleted(canvasDocId(canvasId))) {
      readded.push(canvasId);
    }
  }
  if (readded.length > 0) {
    context.serverWrite(LIST_DOC_ID, doc, () => {
      for (const canvasId of readded) {
        canvases.delete(canvasId);
      }
    });
  }
}
