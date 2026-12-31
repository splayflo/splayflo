import { parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";
import { dropDocRows } from "./dropDocRows";
import { readCopiesOwed } from "./readCopiesOwed";
import type { DocCounters } from "./types";
import { writeCopiesOwed } from "./writeCopiesOwed";

/** The keys of one document's rows of one kind: `[docId, "<kind>:…"]`, `;` being the character after `:`. */
function rowsOfKind(docId: string, kind: "l" | "q"): IDBKeyRange {
  return IDBKeyRange.bound(
    [docId, `${kind}:`],
    [docId, `${kind};`],
    false,
    true
  );
}

/**
 * Takes one document of an owed canvas out of `copiesOwed` (versions spec §2,
 * "The owed copy"), answered or left out, in the caller's readwrite
 * transaction over `rows`, `docs` and `meta`, and clears what it holds
 * unsent, reading no stored value (a document left out may hold one that is
 * not a row): a history's rows and `docs` entry go whole by key range
 * (`dropDocRows`); the canvas document's `l:` and `q:` rows go by key range,
 * and its `docs` entry is put from the rows left (`rowCount` counted by key,
 * `unsent` and `held` 0), its other rows and its overlay staying for its
 * session. Answers true when it was the canvas's last owed document: the
 * canvas has then left `copiesOwed`, and the caller calls `dropOwed`. A
 * document that is not owed (another tab answered it first) changes nothing
 * and answers false. Presence-aware storage leaves the physical rows to the
 * guarded deletion handler. Its acknowledged rows no longer count as unsent
 * or held, so they cannot be offered again or keep a deleted canvas unsweepable.
 */
export async function clearOwedDoc(
  tx: IDBTransaction,
  canvasId: string,
  docId: string,
  deferCleanup = false
): Promise<boolean> {
  const owed = await readCopiesOwed(tx);
  const docIds = owed.get(canvasId);
  if (docIds === undefined || !docIds.includes(docId)) {
    return false;
  }
  if (deferCleanup || parseDocId(docId)?.kind === "canvas") {
    const rows = tx.objectStore(SYNC_ROWS_STORE);
    if (!deferCleanup) {
      await promisifyRequest(rows.delete(rowsOfKind(docId, "l")));
      await promisifyRequest(rows.delete(rowsOfKind(docId, "q")));
    }
    const counters: DocCounters = {
      rowCount: await promisifyRequest(rows.count(docRowsRange(docId))),
      unsent: 0,
      held: 0,
      ...(deferCleanup ? { owedAcknowledged: true } : {}),
    };
    await promisifyRequest(
      tx.objectStore(SYNC_DOCS_STORE).put(counters, docId)
    );
  } else {
    await dropDocRows(tx, docId);
  }
  const left = docIds.filter((id) => id !== docId);
  if (left.length > 0) {
    owed.set(canvasId, left);
  } else {
    owed.delete(canvasId);
  }
  await writeCopiesOwed(tx, owed);
  return left.length === 0;
}
