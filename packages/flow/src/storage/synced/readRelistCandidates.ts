import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  parseDocId,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type * as Y from "yjs";
import {
  RELIST_AFTER_MS,
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { loadDocFromRows } from "./loadDocFromRows";
import { localRowTime } from "./localRowTime";
import type { RelistCandidate } from "./types";

/**
 * The canvas documents of one person's database the cleanup pass may relist
 * as "Recovered canvas N" (sync spec §11, "Recovered canvases"), read in one
 * readonly transaction: each canvas document `listed` says the list lacks,
 * that is not in the `deleted` store, whose document (loaded as a live copy
 * loads it, `q:` rows included) holds this device's own `l:` rows (it was
 * made or edited here) the newest of which is more than `RELIST_AFTER_MS`
 * old at `now` (a canvas whose own rows were all folded into `f` is not
 * judged), and that does not hold the `deleted` flag. A canvas another
 * device is still moving holds no own row here, so it is never one. A
 * document that cannot be loaded is not one (logged). Each comes with the
 * nodes its document holds, for the entry's `nodeCount`.
 */
export async function readRelistCandidates(
  db: IDBDatabase,
  input: { now: number; listed: (canvasId: string) => boolean }
): Promise<RelistCandidate[]> {
  const tx = db.transaction([
    SYNC_DOCS_STORE,
    SYNC_ROWS_STORE,
    SYNC_DELETED_STORE,
  ]);
  const docIds = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).getAllKeys()
  );
  const candidates: RelistCandidate[] = [];
  for (const docId of docIds) {
    const parsed = typeof docId === "string" ? parseDocId(docId) : null;
    if (
      typeof docId !== "string" ||
      parsed?.kind !== "canvas" ||
      input.listed(parsed.canvasId) ||
      (await isCanvasDeleted(tx, parsed.canvasId))
    ) {
      continue;
    }
    let loaded: { doc: Y.Doc; rowKeys: string[] };
    try {
      loaded = await loadDocFromRows(tx, docId, { held: true });
    } catch (error) {
      console.warn(
        `flow: ${docId} cannot be loaded from its rows, so the cleanup pass does not relist it`,
        error
      );
      continue;
    }
    const { doc, rowKeys } = loaded;
    try {
      const times = rowKeys.flatMap((rowKey) => {
        const time = localRowTime(rowKey);
        return time === null ? [] : [time];
      });
      if (
        times.length === 0 ||
        input.now - Math.max(...times) <= RELIST_AFTER_MS ||
        doc.getMap<unknown>(CANVAS_META).get(CANVAS_DELETED_KEY) === true
      ) {
        continue;
      }
      candidates.push({
        canvasId: parsed.canvasId,
        nodeCount: doc.getMap<unknown>(CANVAS_NODES).size,
      });
    } finally {
      doc.destroy();
    }
  }
  return candidates;
}
