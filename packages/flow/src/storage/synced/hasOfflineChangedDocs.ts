import { promisifyRequest } from "idb-keyval";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_META_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { readCopiesOwed } from "./readCopiesOwed";
import { readOfflineChanged } from "./readOfflineChanged";
import type { OfflineChangedDocsDeps } from "./types";

/**
 * Whether a document is left that a sender would send marked now: the read
 * of "sent out" (versions spec §2). In one readonly transaction over `rows`,
 * `docs`, `deleted` and `meta`, each document the `unsent` index finds is
 * judged by the push's own read (`readOfflineChanged`, the one judgment),
 * with the canvases in `copiesOwed` and the demoted documents left out as
 * the senders leave them out; a history the removal handler holds and a
 * document whose rows cannot be read (logged) are left out too, so a
 * document that can never be sent never holds "sent out" false. Answers at
 * the first one found.
 */
export async function hasOfflineChangedDocs(
  deps: OfflineChangedDocsDeps
): Promise<boolean> {
  const tx = deps.db.transaction([
    SYNC_ROWS_STORE,
    SYNC_DOCS_STORE,
    SYNC_DELETED_STORE,
    SYNC_META_STORE,
  ]);
  const docIds = await promisifyRequest(
    tx
      .objectStore(SYNC_DOCS_STORE)
      .index(SYNC_DOCS_UNSENT_INDEX)
      .getAllKeys(IDBKeyRange.lowerBound(1))
  );
  const read = {
    now: deps.now(),
    owedCanvases: new Set((await readCopiesOwed(tx)).keys()),
    demoted: deps.offline.isDemoted,
  };
  for (const docId of docIds) {
    if (typeof docId !== "string" || deps.awaitingRemoval(docId)) {
      continue;
    }
    try {
      if ((await readOfflineChanged(tx, docId, read)) !== null) {
        return true;
      }
    } catch (error) {
      console.warn(
        `flow: the rows of ${docId} could not be read; it does not hold "sent out" false`,
        error
      );
    }
  }
  return false;
}
