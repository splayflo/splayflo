import { loadDoc, mergeSharedCanvasOrigins, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { FOLDED_ROW_KEY, SYNC_DOCS_STORE, SYNC_ROWS_STORE } from "./constants";
import { isDocCounters } from "./isDocCounters";
import { localRowKey } from "./localRowKey";
import { parseRowKey } from "./parseRowKey";
import { readDocRows } from "./readDocRows";
import { rowWaitingSince } from "./rowWaitingSince";
import type { DocCounters, StoredRow } from "./types";

/**
 * Folds one document's rows in the caller's transaction (sync spec §6,
 * "Folding", spike rule 3): `f`, every `r:` and `x:` row and every acked `l:`
 * row are applied to a fresh document whose `encodeStateAsUpdate` becomes the
 * new `f` (pending parts included, so an update still waiting for its
 * dependency survives); the unacked `l:` rows are merged with `mergeUpdates`
 * into one new unacked `l:<now>-<uuid>` row, an outbox row holding exactly
 * what they held; the rows read are deleted and the counters are set from
 * the rows left. `q:` rows are left as they are. A document with nothing to
 * fold is left unwritten. The caller decides when (at `SYNC_FOLD_ROWS`) and
 * gives a transaction of its own (`inRowsTransaction`): a fold adds no
 * content, so it never shares a batch's. The new `l:` row's key carries the
 * fold's `now` (the recovered-canvas pass reads key times), so the row's
 * `since` keeps the smallest `rowWaitingSince` of the rows merged (versions
 * spec §2).
 */
export async function foldDocRows(
  tx: IDBTransaction,
  docId: string,
  now: number
): Promise<void> {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    throw new Error(`Not a document id: ${docId}`);
  }
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const current: unknown = await promisifyRequest(docs.get(docId));
  if (isDocCounters(current) && current.owedAcknowledged === true) {
    return;
  }
  const store = tx.objectStore(SYNC_ROWS_STORE);
  const folded: Uint8Array[] = [];
  const unsent: StoredRow[] = [];
  let since: number | null = null;
  const read: string[] = [];
  let held = 0;
  for (const { rowKey, row } of await readDocRows(store, docId)) {
    const kind = parseRowKey(rowKey)?.kind;
    if (kind === undefined) {
      throw new Error(`Not a row key: ${rowKey} in ${docId}`);
    }
    if (kind === "q") {
      held += 1;
      continue;
    }
    read.push(rowKey);
    if (kind === "l" && !row.acked) {
      unsent.push(row);
      const waiting = rowWaitingSince(rowKey, row);
      if (waiting !== null && (since === null || waiting < since)) {
        since = waiting;
      }
    } else {
      folded.push(row.bytes);
    }
  }
  if (read.length === 0) {
    return;
  }

  const written: [string, StoredRow][] = [];
  if (folded.length > 0) {
    const doc = loadDoc(parsed.kind, folded);
    written.push([
      FOLDED_ROW_KEY,
      { bytes: Y.encodeStateAsUpdate(doc), acked: true },
    ]);
    doc.destroy();
  }
  if (unsent.length > 0) {
    const sharedOrigin = mergeSharedCanvasOrigins(unsent);
    written.push([
      localRowKey(now, crypto.randomUUID()),
      {
        bytes: Y.mergeUpdates(unsent.map(({ bytes }) => bytes)),
        acked: false,
        ...(since === null ? {} : { since }),
        ...(sharedOrigin === undefined ? {} : { sharedOrigin }),
      },
    ]);
  }
  await Promise.all(
    read.map((rowKey) => promisifyRequest(store.delete([docId, rowKey])))
  );
  await Promise.all(
    written.map(([rowKey, row]) =>
      promisifyRequest(store.put(row, [docId, rowKey]))
    )
  );
  const counters = {
    rowCount: written.length + held,
    unsent: unsent.length > 0 ? 1 : 0,
    held,
  } satisfies DocCounters;
  await promisifyRequest(docs.put(counters, docId));
}
