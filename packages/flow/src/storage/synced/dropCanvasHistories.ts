import { dropDocRows } from "./dropDocRows";
import { heldCanvasHistoryDocIds } from "./heldCanvasHistoryDocIds";

/**
 * Drops every history document of a canvas this device holds (`llm:<id>:`,
 * `text:<id>:` and `chat:<id>:`, by id prefix, as §7's adoption finds them:
 * `heldCanvasHistoryDocIds`): their rows and `docs` entries, in the caller's
 * readwrite transaction over `rows` and `docs`. Answers the ids dropped.
 */
export async function dropCanvasHistories(
  tx: IDBTransaction,
  canvasId: string
): Promise<string[]> {
  const docIds = await heldCanvasHistoryDocIds(tx, canvasId);
  for (const docId of docIds) {
    await dropDocRows(tx, docId);
  }
  return docIds;
}
