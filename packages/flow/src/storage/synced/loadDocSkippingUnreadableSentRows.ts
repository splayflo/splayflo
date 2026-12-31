import { loadDoc, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { FOLDED_ROW_KEY, SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";
import { isSentRow } from "./isSentRow";
import { isStoredRow } from "./isStoredRow";
import { parseRowKey } from "./parseRowKey";
import { rowWaitingSince } from "./rowWaitingSince";

/**
 * A document loaded as `loadDocFromRows` loads it (`f` first, then every
 * other row in key order; `held` says whether `q:` rows count), except that
 * a row Yjs cannot read is skipped, logged, when the server holds what it
 * held (`isSentRow`: an exchange's answer brings it back, and the daily
 * rebuild replaces the rows). One that cannot be read and that the server
 * may not hold (an unacked `l:` row, a `q:` row, a stored value that is not
 * a row) throws, logged: it may be the only copy, so nothing loads without
 * it. Answers the document, the keys of the rows applied (for the caller's
 * acks), the keys skipped and `waitingSince`, the smallest waiting time of the
 * unacked `l:` rows applied, as `loadDocFromRows` answers it. Reads through the caller's transaction over
 * `rows`; writes nothing.
 */
export async function loadDocSkippingUnreadableSentRows(
  tx: IDBTransaction,
  docId: string,
  { held }: { held: boolean }
): Promise<{
  doc: Y.Doc;
  rowKeys: string[];
  skipped: string[];
  waitingSince: number | null;
}> {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    throw new Error(`Not a document id: ${docId}`);
  }
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const [keys, values] = await Promise.all([
    promisifyRequest(store.getAllKeys(docRowsRange(docId))),
    promisifyRequest<unknown[]>(store.getAll(docRowsRange(docId))),
  ]);
  const rows = keys
    .map((key, index) => ({
      rowKey: Array.isArray(key) ? key[1] : key,
      value: values[index],
    }))
    .filter(
      ({ rowKey }) =>
        held || typeof rowKey !== "string" || parseRowKey(rowKey)?.kind !== "q"
    );
  const doc = loadDoc(parsed.kind, []);
  const rowKeys: string[] = [];
  const skipped: string[] = [];
  let waitingSince: number | null = null;
  for (const { rowKey, value } of [
    ...rows.filter((row) => row.rowKey === FOLDED_ROW_KEY),
    ...rows.filter((row) => row.rowKey !== FOLDED_ROW_KEY),
  ]) {
    try {
      if (!isStoredRow(value)) {
        throw new Error("The stored value is not a row");
      }
      Y.applyUpdate(doc, value.bytes);
      rowKeys.push(String(rowKey));
      if (typeof rowKey === "string" && !value.acked) {
        const waiting = rowWaitingSince(rowKey, value);
        if (
          waiting !== null &&
          (waitingSince === null || waiting < waitingSince)
        ) {
          waitingSince = waiting;
        }
      }
    } catch (error) {
      if (!(typeof rowKey === "string" && isSentRow(rowKey, value))) {
        console.warn(
          `flow: ${docId}'s row ${String(rowKey)} cannot be read, and the server may not hold it; ${docId} does not open`,
          error
        );
        doc.destroy();
        throw error;
      }
      console.warn(
        `flow: ${docId}'s row ${rowKey} cannot be read; the server holds it, so ${docId} opens without it until the stream and the daily pass's rebuild bring it back`,
        error
      );
      skipped.push(rowKey);
    }
  }
  return { doc, rowKeys, skipped, waitingSince };
}
