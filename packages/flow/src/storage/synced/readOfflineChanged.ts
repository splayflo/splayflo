import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { isDocCounters } from "./isDocCounters";
import { isOfflineChangedIn } from "./isOfflineChangedIn";
import { loadDocFromRows } from "./loadDocFromRows";
import { readDocRows } from "./readDocRows";
import { unackedWaitingSince } from "./unackedWaitingSince";

/**
 * The push's read of whether a document is offline-changed now (versions
 * spec §2), through the caller's transaction over `rows`, `docs` and
 * `deleted`: its `docs` value and its rows' waiting time
 * (`unackedWaitingSince`), judged by `isOfflineChangedIn`, which the
 * exchange judges its loaded copy by too. When it is, it answers the document's whole
 * state, `Y.encodeStateAsUpdate` of it loaded from every row but `q:` rows
 * (never a merge of rows); otherwise null, loading nothing. A document with
 * no `docs` entry, or one that is not counters, answers null. Rows that
 * cannot be read reject, as `readDocRows` does.
 */
export async function readOfflineChanged(
  tx: IDBTransaction,
  docId: string,
  input: {
    now: number;
    owedCanvases: ReadonlySet<string>;
    demoted: (docId: string) => boolean;
  }
): Promise<{ whole: Uint8Array } | null> {
  const counters: unknown = await promisifyRequest(
    tx.objectStore(SYNC_DOCS_STORE).get(docId)
  );
  if (!isDocCounters(counters)) {
    return null;
  }
  const rows = await readDocRows(tx.objectStore(SYNC_ROWS_STORE), docId);
  if (
    !(await isOfflineChangedIn(tx, {
      docId,
      counters,
      waitingSince: unackedWaitingSince(rows),
      ...input,
    }))
  ) {
    return null;
  }
  const { doc } = await loadDocFromRows(tx, docId, { held: false });
  try {
    return { whole: Y.encodeStateAsUpdate(doc) };
  } finally {
    doc.destroy();
  }
}
