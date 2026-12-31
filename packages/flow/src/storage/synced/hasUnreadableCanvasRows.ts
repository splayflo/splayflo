import { canvasDocId } from "@splayflo/sync";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";
import { loadDocFromRows } from "./loadDocFromRows";

/**
 * Whether a document of the canvas this device holds cannot be loaded from
 * its rows (sync spec §7, "Adopting a canvas": "A history whose rows cannot
 * be read refuses the Replace with nothing written"): the canvas document,
 * then every history document of it (`heldCanvasHistoryDocIds`), each loaded
 * as a live copy loads it (`loadDocFromRows`, `q:` rows included) and
 * destroyed. The first whose load throws is logged and answers true, as the
 * exchange and the removal handler count a load that throws. Writes nothing.
 */
export async function hasUnreadableCanvasRows(
  db: IDBDatabase,
  canvasId: string
): Promise<boolean> {
  const docIds = [
    canvasDocId(canvasId),
    ...(await heldCanvasHistoryDocIds(
      db.transaction(SYNC_DOCS_STORE),
      canvasId
    )),
  ];
  for (const docId of docIds) {
    try {
      const { doc } = await loadDocFromRows(
        db.transaction(SYNC_ROWS_STORE),
        docId,
        { held: true }
      );
      doc.destroy();
    } catch (error) {
      console.warn(
        `flow: the rows of ${docId} could not be read; canvas ${canvasId} cannot be replaced`,
        error
      );
      return true;
    }
  }
  return false;
}
