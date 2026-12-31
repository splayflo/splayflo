import { historyDocIdPrefixes } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { SYNC_DOCS_STORE } from "./constants";

/** Above every character of a document id, which is `encodeURIComponent` text. */
const ID_END = String.fromCharCode(0xff_ff);

/**
 * Every history document of a canvas this device holds (sync spec §7,
 * "Adopting a canvas": every `llm:<id>:`, `text:<id>:` and `chat:<id>:`
 * document, by id prefix), found by its `docs` entry, which every row write
 * keeps (§6, counters): kinds in `historyDocIdPrefixes` order (LLM first),
 * each kind in id order. Reads through the
 * caller's transaction over `docs`; writes nothing.
 */
export async function heldCanvasHistoryDocIds(
  tx: IDBTransaction,
  canvasId: string
): Promise<string[]> {
  const docIds: string[] = [];
  for (const prefix of historyDocIdPrefixes(canvasId)) {
    const keys = await promisifyRequest(
      tx
        .objectStore(SYNC_DOCS_STORE)
        .getAllKeys(IDBKeyRange.bound(prefix, `${prefix}${ID_END}`))
    );
    for (const key of keys) {
      if (typeof key === "string") {
        docIds.push(key);
      }
    }
  }
  return docIds;
}
