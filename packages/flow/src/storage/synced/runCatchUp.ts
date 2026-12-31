import { LIST_DOC_ID, parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { isSyncUpgradeRequired } from "@/storage/errors";
import {
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_MAX_STEP1,
  SYNC_META_STORE,
} from "./constants";
import { exchangeDocs } from "./exchangeDocs";
import { inRowsTransaction } from "./inRowsTransaction";
import { listSyncChanges } from "./listSyncChanges";
import { pushDeletionFlags } from "./pushDeletionFlags";
import { readCopiesOwed } from "./readCopiesOwed";
import { readSyncMeta } from "./readSyncMeta";
import { recordListKnown } from "./recordListKnown";
import type { CatchUpDeps, SyncListing } from "./types";
import { updateSendOrder } from "./updateSendOrder";
import { writeSyncMeta } from "./writeSyncMeta";

/**
 * The documents with unsent rows and, after a reset, every document this
 * database holds, and the canvases in `copiesOwed`, read in one transaction.
 */
async function heldDocIds(
  db: IDBDatabase,
  reset: boolean
): Promise<{ docIds: IDBValidKey[]; owed: ReadonlySet<string> }> {
  const tx = db.transaction([SYNC_DOCS_STORE, SYNC_META_STORE]);
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const owed = new Set((await readCopiesOwed(tx)).keys());
  const docIds = await promisifyRequest(
    reset
      ? docs.getAllKeys()
      : docs.index(SYNC_DOCS_UNSENT_INDEX).getAllKeys(IDBKeyRange.lowerBound(1))
  );
  return { docIds, owed };
}

/** Whether a document belongs to a canvas in `copiesOwed`. */
function isOwed(owed: ReadonlySet<string>, docId: string): boolean {
  const parsed = parseDocId(docId);
  return parsed !== null && parsed.kind !== "list" && owed.has(parsed.canvasId);
}

/**
 * The documents step 3.2 exchanges, in its SyncStep1 order: the documents
 * this tab waits for, then the rest, canvases before histories, and the
 * list last (the caller gives it a chunk of its own). Never a document
 * listed `deleted` (`skipped`: its rows stay while its canvas is open
 * here), a history waiting for the removal handler (those listed `removed`
 * among them), or a document of a canvas in `copiesOwed` (the owed copy
 * sends those, versions spec §2). A document exchanged before the listing
 * was read is exchanged again: that answer may miss a listed change, or its
 * rows may not have committed.
 */
async function docsToExchange(
  deps: CatchUpDeps,
  listing: SyncListing,
  skipped: ReadonlySet<string>
): Promise<string[]> {
  const { docIds: held, owed } = await heldDocIds(
    deps.exchange.db,
    listing.reset
  );
  const ids = new Set<string>();
  for (const { docId, status } of listing.docs) {
    if (status === "live") {
      ids.add(docId);
    }
  }
  for (const docId of held) {
    if (typeof docId === "string") {
      ids.add(docId);
    }
  }
  const wanted = deps.wanted().filter((docId) => docId !== LIST_DOC_ID);
  const rest = [...ids]
    .filter((docId) => docId !== LIST_DOC_ID && !wanted.includes(docId))
    .sort((first, second) => updateSendOrder(first) - updateSendOrder(second));
  return [
    ...wanted.filter((docId) => ids.has(docId)),
    ...rest,
    ...(ids.has(LIST_DOC_ID) ? [LIST_DOC_ID] : []),
  ].filter(
    (docId) =>
      !(
        skipped.has(docId) ||
        deps.removal.waiting.has(docId) ||
        isOwed(owed, docId)
      )
  );
}

/**
 * Catch-up steps 3.1 to 3.3 (sync spec §8, "On every `open`", step 3), run
 * by the caller under the catch-up lock:
 * 1. reads `cursor` and `storeId`, and the listing from them, page after
 *    page (`listSyncChanges`), keeps each history listed `removed` waiting
 *    for the removal handler, then calls `listingRead()` (so the push, which
 *    may send histories from then on, skips them); after a reset the
 *    deleted store's flags are pushed (`pushDeletionFlags`) before anything
 *    is exchanged, so a canvas deleted here is answered `deleted` rather
 *    than sent back;
 * 2. hands each entry listed `deleted` to the deletion handler, and exchanges the
 *    documents listed `live` and every document with unsent rows (after a
 *    reset, every document this database holds), never a history listed
 *    `removed` nor a document of an owed canvas, the list last in a chunk of its own (by then every canvas
 *    with unsent rows has been answered, so the list's Update is not held
 *    back), the others `SYNC_MAX_STEP1` at a time, each chunk less the
 *    documents this catch-up already exchanged (a history pulled through its
 *    canvas's step in an earlier chunk). A chunk's loaded copies stay in
 *    memory until its Updates are answered, and its canvases' histories are
 *    pulled and answered `SYNC_MAX_STEP1` at a time (`exchangeDocs`), so at
 *    most twice that many loaded copies are held at once; the list answered `ok` or `pulled`
 *    records `listKnown`. Once every canvas
 *    exchanged here has its answer stored, the histories waiting for the
 *    removal handler are judged, with `signal` (so a judgment's request
 *    never holds the lock past the run);
 * 3. then, in one transaction, the cursor becomes the listing's first
 *    page's `headSeq`, or, when a history listed `removed` was left
 *    undecided (its canvas's rows could not be read), the lowest such
 *    entry's `lastSeq` minus 1 if that is lower (replacing the stored cursor
 *    after a reset, else the larger of it and the stored one), and its
 *    `storeId` is recorded. An undecided entry is so listed `removed` again
 *    by the next catch-up, after a reload too, and judged again; the entries
 *    after it are listed again until it is judged.
 * A failed request rejects, leaving the cursor; so does an aborted signal,
 * checked before the cursor is written.
 */
export async function runCatchUp(
  deps: CatchUpDeps,
  signal: AbortSignal
): Promise<"caught-up" | "pull-only"> {
  try {
    await catchUp(deps, signal, false);
    return "caught-up";
  } catch (error) {
    if (!isSyncUpgradeRequired(error)) {
      throw error;
    }
    await catchUp(deps, signal, true);
    return "pull-only";
  }
}

async function catchUp(
  deps: CatchUpDeps,
  signal: AbortSignal,
  pullOnly: boolean
): Promise<void> {
  const { exchange } = deps;
  const stored = await readSyncMeta(exchange.db.transaction(SYNC_META_STORE));
  const listing = await listSyncChanges(
    deps.remote,
    { cursor: stored.cursor, storeId: stored.storeId, world: deps.world },
    signal
  );
  signal.throwIfAborted();
  // Before the push may send histories: from here on it skips these.
  for (const { docId, status } of listing.docs) {
    if (status === "removed") {
      deps.removal.defer(docId);
    }
  }
  deps.listingRead();
  if (listing.reset && !pullOnly) {
    await pushDeletionFlags(exchange, signal);
  }
  const skipped = new Set<string>();
  for (const { docId, status } of listing.docs) {
    if (status === "deleted") {
      skipped.add(docId);
      await exchange.onDeleted(docId);
    }
  }
  // Only what this catch-up exchanged, after reading its listing, is skipped.
  const done = new Set<string>();
  const exchangeChunk = async (docIds: readonly string[]) => {
    signal.throwIfAborted();
    const outcomes = await exchangeDocs(exchange, docIds, {
      priority: "normal",
      signal,
      excluded: deps.removal.waiting,
      mode: pullOnly ? "pull-only" : "require-write",
    });
    for (const docId of outcomes.keys()) {
      done.add(docId);
    }
    if (await recordListKnown(exchange.db, outcomes)) {
      deps.report({ listKnown: true });
    }
  };
  const docIds = await docsToExchange(deps, listing, skipped);
  let rest = docIds.filter((docId) => docId !== LIST_DOC_ID);
  while (rest.length > 0) {
    await exchangeChunk(rest.slice(0, SYNC_MAX_STEP1));
    rest = rest.slice(SYNC_MAX_STEP1).filter((docId) => !done.has(docId));
  }
  // The list last, alone: every canvas with unsent rows is answered by now,
  // so its Update is not held back, and it carries what the server lacks
  // (after a restore, more than the unacked rows the push would send).
  if (docIds.includes(LIST_DOC_ID)) {
    await exchangeChunk([LIST_DOC_ID]);
  }
  if (pullOnly) {
    // A compatible reopen must still refill the store and settle owed copies.
    return;
  }
  const undecided = await deps.removal.judgeWaiting(signal);
  signal.throwIfAborted();
  // Never past an entry listed `removed` that a judgment left undecided: the
  // next listing, after a reload too, names it again.
  const reached = listing.docs.reduce(
    (head, { docId, status, lastSeq }) =>
      status === "removed" && undecided.has(docId)
        ? Math.min(head, lastSeq - 1)
        : head,
    listing.headSeq
  );
  await inRowsTransaction(
    exchange.db,
    async (tx) => {
      const { cursor } = await readSyncMeta(tx);
      await writeSyncMeta(tx, {
        cursor: listing.reset ? reached : Math.max(cursor, reached),
        storeId: listing.storeId,
      });
    },
    [SYNC_META_STORE]
  );
}
