import { loadDoc, parseDocId } from "@splayflo/sync";
import type * as Y from "yjs";
import { FOLDED_ROW_KEY, SYNC_ROWS_STORE } from "./constants";
import { parseRowKey } from "./parseRowKey";
import { readDocRows } from "./readDocRows";
import { unackedWaitingSince } from "./unackedWaitingSince";

/**
 * A fresh document of the id's kind with every row of it applied, `f` first,
 * then the others in key order (sync spec §6, "Loading a document"), and the
 * keys of the rows applied, for the caller's acks. A document with no rows
 * answers an empty document. `held` says whether `q:` rows count: a live copy
 * and the removal handler's look include them (`true`); a copy that is sent
 * and a fold leave them out (`false`). Reads through the caller's transaction
 * over `rows`, readonly or the readwrite one a write shares (a fold's), so it
 * sees what that transaction wrote; it writes nothing and waits on nothing
 * but that transaction's requests. `waitingSince` is the
 * `unackedWaitingSince` of the rows applied (versions spec §2): the smallest
 * waiting time of their unacked `l:` rows, null when there are none; a `q:`
 * row is never one.
 */
export async function loadDocFromRows(
  tx: IDBTransaction,
  docId: string,
  { held }: { held: boolean }
): Promise<{ doc: Y.Doc; rowKeys: string[]; waitingSince: number | null }> {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    throw new Error(`Not a document id: ${docId}`);
  }
  const rows = (
    await readDocRows(tx.objectStore(SYNC_ROWS_STORE), docId)
  ).filter(({ rowKey }) => held || parseRowKey(rowKey)?.kind !== "q");
  const ordered = [
    ...rows.filter(({ rowKey }) => rowKey === FOLDED_ROW_KEY),
    ...rows.filter(({ rowKey }) => rowKey !== FOLDED_ROW_KEY),
  ];
  return {
    doc: loadDoc(
      parsed.kind,
      ordered.map(({ row }) => row.bytes)
    ),
    rowKeys: ordered.map(({ rowKey }) => rowKey),
    waitingSince: unackedWaitingSince(ordered),
  };
}
