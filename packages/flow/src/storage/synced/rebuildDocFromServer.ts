import { loadDoc, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { FOLDED_ROW_KEY, SYNC_ROWS_STORE } from "./constants";
import type { CheckCanvasMaintenance } from "./createCanvasPresence";
import { docRowsRange } from "./docRowsRange";
import { dropDocRows } from "./dropDocRows";
import { exchangeRowKey } from "./exchangeRowKey";
import { inRowsTransaction } from "./inRowsTransaction";
import { isSentRow } from "./isSentRow";
import { isStoredRow } from "./isStoredRow";
import { putRows } from "./putRows";
import type { RebuildOutcome, StoredRow } from "./types";

/** Whether two key lists hold the same keys in the same order. */
function sameKeys(first: readonly unknown[], second: readonly unknown[]) {
  return (
    first.length === second.length &&
    first.every((key, index) => key === second[index])
  );
}

/**
 * Whether the server's copy holds what each row holds: the copy loads as a
 * document of its kind, holds something, and applying every row to it, `f`
 * first, integrates nothing (a row Yjs cannot read is left to its ack: the
 * server answered that it stored it, or sent it).
 */
function copyHoldsRows(
  docId: string,
  copy: Uint8Array,
  rows: readonly { rowKey: string; row: StoredRow }[]
): boolean {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    return false;
  }
  let server: Y.Doc;
  try {
    const { structs, ds } = Y.decodeUpdate(copy);
    if (structs.length === 0 && ds.clients.size === 0) {
      return false;
    }
    server = loadDoc(parsed.kind, [copy]);
  } catch {
    return false;
  }
  let integrated = false;
  server.on("update", () => {
    integrated = true;
  });
  const ordered = [
    ...rows.filter(({ rowKey }) => rowKey === FOLDED_ROW_KEY),
    ...rows.filter(({ rowKey }) => rowKey !== FOLDED_ROW_KEY),
  ];
  for (const { row } of ordered) {
    try {
      Y.applyUpdate(server, row.bytes);
    } catch {
      // Unreadable: the reason the document is rebuilt; its ack stands.
    }
  }
  server.destroy();
  return !integrated;
}

/**
 * The device's rebuild of one document whose rows cannot be read, from the
 * server's whole copy (`copy`, as `readServerCopy` answered it), in one
 * readwrite transaction over `rows` and `docs`. It replaces the document's
 * rows only when nothing this device holds can be lost:
 * - its rows are exactly `rowKeys`, the ones judged before the copy was
 *   asked for (a row written or dropped since: `rows-changed`);
 * - every row is sent (`isSentRow`: no unacked `l:` row, no `q:` row, no
 *   value that is not a row; else `unsent`);
 * - the copy holds what every readable row holds (`server-lacks` when it is
 *   empty, does not load, or a row integrates something into it): the acks
 *   say the server stored those rows, and the copy is checked against them,
 *   since a server restored from a backup can lack what it once acked.
 * Then every row and the `docs` entry go (`dropDocRows`) and the copy is
 * written as one acked `x:` row, counted (`putRows`), so the document loads
 * as the server holds it. Writes nothing otherwise. Rejects when the
 * transaction fails, keeping nothing.
 */
export async function rebuildDocFromServer(
  db: IDBDatabase,
  input: { docId: string; rowKeys: readonly string[]; copy: Uint8Array },
  checkMaintenance?: CheckCanvasMaintenance
): Promise<RebuildOutcome> {
  const { docId, rowKeys, copy } = input;
  return await inRowsTransaction(
    db,
    async (tx) => {
      const store = tx.objectStore(SYNC_ROWS_STORE);
      const [keys, values] = await Promise.all([
        promisifyRequest(store.getAllKeys(docRowsRange(docId))),
        promisifyRequest<unknown[]>(store.getAll(docRowsRange(docId))),
      ]);
      const stored = keys.map((key) => (Array.isArray(key) ? key[1] : key));
      if (!sameKeys(stored, rowKeys)) {
        return "rows-changed";
      }
      const rows: { rowKey: string; row: StoredRow }[] = [];
      for (const [index, rowKey] of stored.entries()) {
        const value = values[index];
        if (
          typeof rowKey !== "string" ||
          !isStoredRow(value) ||
          !isSentRow(rowKey, value)
        ) {
          return "unsent";
        }
        rows.push({ rowKey, row: value });
      }
      if (!copyHoldsRows(docId, copy, rows)) {
        return "server-lacks";
      }
      await dropDocRows(tx, docId);
      await putRows(tx, [
        {
          docId,
          rowKey: exchangeRowKey(crypto.randomUUID()),
          bytes: copy,
          acked: true,
        },
      ]);
      return "rebuilt";
    },
    [],
    checkMaintenance
  );
}
