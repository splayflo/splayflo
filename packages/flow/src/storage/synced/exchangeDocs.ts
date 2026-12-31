import {
  CANVAS_NODES,
  canvasDocId,
  type ExchangeReply,
  type ExchangeStatus,
  LIST_DOC_ID,
  mergeSharedCanvasOrigins,
  parseDocId,
  parseSyncMessage,
  REMOTE_ORIGIN,
  type SharedCanvasWriteOrigin,
  syncStep1Message,
  updateMessage,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { isSyncUpgradeRequired, SyncRemoteError } from "@/storage/errors";
import { bringLiveCopyUpToRows } from "./bringLiveCopyUpToRows";
import { canvasHistoryDocIds } from "./canvasHistoryDocIds";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_DOCS_UNSENT_INDEX,
  SYNC_MAX_STEP1,
  SYNC_META_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { exchangeRowKey } from "./exchangeRowKey";
import { isDocCounters } from "./isDocCounters";
import { isHistoryDocId } from "./isHistoryDocId";
import { isOfflineChangedIn } from "./isOfflineChangedIn";
import { isWithinRequestBody } from "./isWithinRequestBody";
import { loadDocFromRows } from "./loadDocFromRows";
import { loadDocFromUsableRows } from "./loadDocFromUsableRows";
import { parseRowKey } from "./parseRowKey";
import { readCopiesOwed } from "./readCopiesOwed";
import { readStoredRow } from "./readStoredRow";
import { storeUpdateReplies } from "./storeUpdateReplies";
import type {
  DeviceRow,
  DocExchangeOutcome,
  ExchangeDocsDeps,
  ExchangeDocsOptions,
} from "./types";
import { updateSendOrder } from "./updateSendOrder";
import { whenRowsCommitted } from "./whenRowsCommitted";

/** One document's exchange: the copy loaded from its committed rows, then what the server answered. */
type Exchange = {
  docId: string;
  /** Loaded with `held: false` (no `q:` rows), the server's SyncStep2 applied. */
  doc: Y.Doc;
  /** The `l:` rows the loaded copy held: the rows an `ok` acks and a `refused` re-keys. */
  localKeys: string[];
  /**
   * The exchange only pulls: `q:` rows (§6), a history whose node its canvas
   * lacks (the listing and the removal handler decide it), or the list held
   * back behind a canvas with unsent rows (the push sends it after).
   */
  held: boolean;
  /** Unacked `l:` rows when loaded. */
  unsent: number;
  sharedOrigin?: SharedCanvasWriteOrigin;
  status: ExchangeStatus;
  /** The state vector of the server's SyncStep1, which the next request answers. */
  serverState: Uint8Array | null;
  /**
   * Offline-changed when loaded (versions spec §2): the whole state, encoded
   * right after the load, before anything of the server's is applied, which
   * the Update sends marked instead of the difference. Null otherwise.
   */
  marked: Uint8Array | null;
  /** A marked document's SyncStep2 as its `x:` row, not yet queued: written once the marked Update is answered, or the document is only pulled. */
  heldRows: DeviceRow[];
  /**
   * Of a canvas in `copiesOwed` (versions spec §2): not loaded and never
   * sent; it answers `deleted`, as the server would, without `onDeleted`.
   */
  owed: boolean;
};

/** An update holding no struct and no deletion. */
function isEmptyUpdate(update: Uint8Array): boolean {
  return update.length === 2 && update[0] === 0 && update[1] === 0;
}

/** Reads one message of the server's reply; a malformed one is the server's fault, a failed request. */
function parseReply(docId: string, message: Uint8Array) {
  try {
    return parseSyncMessage(message);
  } catch (error) {
    throw new SyncRemoteError(
      "failed",
      `the server's answer for ${docId} could not be read: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/** Applies the server's SyncStep2 to the loaded copy; true when that integrated something (the document's `update` fired). */
function applyAnswer(docId: string, doc: Y.Doc, update: Uint8Array): boolean {
  let integrated = false;
  const onUpdate = () => {
    integrated = true;
  };
  doc.on("update", onUpdate);
  try {
    Y.applyUpdate(doc, update, REMOTE_ORIGIN);
  } catch (error) {
    throw new SyncRemoteError(
      "failed",
      `the server's answer for ${docId} could not be applied: ${error instanceof Error ? error.message : String(error)}`
    );
  } finally {
    doc.off("update", onUpdate);
  }
  return integrated;
}

/** The canvas a canvas or history document belongs to; null for the list. */
function canvasOf(docId: string): string | null {
  const parsed = parseDocId(docId);
  return parsed === null || parsed.kind === "list" ? null : parsed.canvasId;
}

/**
 * The whole state an exchange sends marked (versions spec §2, "The two
 * senders"): the loaded copy's, when `isOfflineChangedIn` (the push's
 * judgment too) holds for its `docs` value and the load's `waitingSince`,
 * and the message fits one request (`isWithinRequestBody`); a whole state
 * too large demotes the document at once, and it goes unmarked. Null
 * otherwise.
 */
async function markedCopy(
  deps: ExchangeDocsDeps,
  tx: IDBTransaction,
  loaded: {
    docId: string;
    doc: Y.Doc;
    counters: unknown;
    waitingSince: number | null;
    owedCanvases: ReadonlySet<string>;
  }
): Promise<Uint8Array | null> {
  const { docId } = loaded;
  if (
    !(await isOfflineChangedIn(tx, {
      docId,
      counters: loaded.counters,
      waitingSince: loaded.waitingSince,
      now: deps.now(),
      owedCanvases: loaded.owedCanvases,
      demoted: deps.offline.isDemoted,
    }))
  ) {
    return null;
  }
  const whole = Y.encodeStateAsUpdate(loaded.doc);
  if (
    isWithinRequestBody(
      { docId, message: updateMessage(whole) },
      deps.maxBodyBytes
    )
  ) {
    return whole;
  }
  deps.offline.demote(
    docId,
    "its whole state is larger than one request may carry"
  );
  return null;
}

/** An owed canvas's document: never loaded, answered `deleted`. */
function owedExchange(docId: string): Exchange {
  return {
    docId,
    doc: new Y.Doc(),
    localKeys: [],
    held: true,
    unsent: 0,
    status: "deleted",
    serverState: null,
    marked: null,
    heldRows: [],
    owed: true,
  };
}

/**
 * Loads each document from its committed rows in one readonly transaction
 * over `rows`, `docs`, `deleted` and `meta`, opened before anything is
 * awaited, and brings its live copy, if one is open, up to the rows first
 * (§6); an offline-changed document's whole state is encoded right after its
 * load (`markedCopy`). A document of a canvas in `copiesOwed`, read first
 * in the same transaction, is not loaded (`owedExchange`). A document
 * whose rows cannot be read (a malformed row) is logged and left out, so it stops nothing else; the list
 * is loaded without a row it cannot read that the server holds
 * (`loadDocFromUsableRows`), so its state vector lacks what that row held and
 * the server's answer brings it back.
 */
async function loadExchanges(
  deps: ExchangeDocsDeps,
  docIds: readonly string[],
  pullOnly: boolean
): Promise<Exchange[]> {
  const tx = deps.db.transaction([
    SYNC_ROWS_STORE,
    SYNC_DOCS_STORE,
    SYNC_DELETED_STORE,
    SYNC_META_STORE,
  ]);
  const owedCanvases = new Set((await readCopiesOwed(tx)).keys());
  const loaded: Exchange[] = [];
  for (const docId of docIds) {
    const canvasId = canvasOf(docId);
    if (canvasId !== null && owedCanvases.has(canvasId)) {
      loaded.push(owedExchange(docId));
      continue;
    }
    const counters: unknown = await promisifyRequest(
      tx.objectStore(SYNC_DOCS_STORE).get(docId)
    );
    if (isDocCounters(counters) && counters.owedAcknowledged === true) {
      // Even after a server reset, a retained acknowledged copy is local only.
      loaded.push(owedExchange(docId));
      continue;
    }
    let doc: Y.Doc;
    let rowKeys: string[];
    let waitingSince: number | null;
    try {
      const live = deps.live.get(docId);
      if (live !== null) {
        await bringLiveCopyUpToRows(tx, docId, live);
      }
      ({ doc, rowKeys, waitingSince } = await loadDocFromUsableRows(tx, docId, {
        held: false,
      }));
    } catch (error) {
      // One unreadable row stops only its own document.
      console.warn(
        `flow: the rows of ${docId} could not be read; it is not exchanged`,
        error
      );
      continue;
    }
    loaded.push({
      docId,
      doc,
      localKeys: rowKeys.filter((rowKey) => parseRowKey(rowKey)?.kind === "l"),
      held: pullOnly || (isDocCounters(counters) && counters.held > 0),
      unsent: isDocCounters(counters) ? counters.unsent : 0,
      sharedOrigin: mergeSharedCanvasOrigins(
        (
          await Promise.all(
            rowKeys
              .filter((key) => parseRowKey(key)?.kind === "l")
              .map((key) =>
                readStoredRow(tx.objectStore(SYNC_ROWS_STORE), docId, key)
              )
          )
        ).flatMap((row) => (row === null ? [{}] : row.acked ? [] : [row]))
      ),
      status: "ok",
      serverState: null,
      marked: pullOnly
        ? null
        : await markedCopy(deps, tx, {
            docId,
            doc,
            counters,
            waitingSince,
            owedCanvases,
          }),
      heldRows: [],
      owed: false,
    });
  }
  return loaded;
}

/** The reply to a request's message `index`; the request queue answers every message in order. */
function replyAt(replies: readonly ExchangeReply[], index: number) {
  const reply = replies[index];
  if (reply === undefined) {
    throw new SyncRemoteError("failed", "the reply misses a message");
  }
  return reply;
}

/**
 * A marked document's answer is stored once its `x:` row may be written
 * (versions spec §2): its held rows are queued and committed, and only then
 * does it join `exchanged`, so no `x:` row of the merge reaches the rows
 * before the copy reached the server.
 */
async function writeHeldRows(
  deps: ExchangeDocsDeps,
  exchanges: readonly Exchange[],
  options: ExchangeDocsOptions,
  exchanged: Set<string>
): Promise<void> {
  if (exchanges.length === 0) {
    return;
  }
  await whenRowsCommitted(
    deps.queue,
    exchanges.flatMap(({ heldRows }) => heldRows),
    options.signal
  );
  for (const exchange of exchanges) {
    exchange.heldRows = [];
    exchanged.add(exchange.docId);
  }
}

/** A marked document whose pull answered `ok`: its `x:` row and its place in `exchanged` wait. */
function waitsForAnswer(exchange: Exchange): boolean {
  return exchange.marked !== null && exchange.status === "ok";
}

/**
 * Steps 1 and 2 for a set of documents: their SyncStep1s in one send, each
 * SyncStep2 that integrated something written as an acked `x:` row, every
 * `deleted` handed to the deletion handler. Answers once those rows have
 * committed and the handler has run: the answers are stored. A marked
 * document's SyncStep2 is applied to its loaded copy all the same, but its
 * row is held (`heldRows`), and it does not join `exchanged` here.
 */
async function pull(
  deps: ExchangeDocsDeps,
  docIds: readonly string[],
  options: ExchangeDocsOptions,
  exchanged: Set<string>
): Promise<Exchange[]> {
  if (docIds.length === 0) {
    return [];
  }
  // An excluded document is brought up to its rows, but not exchanged.
  const exchanges = (
    await loadExchanges(deps, docIds, options.mode === "pull-only")
  ).filter(({ docId }) => !options.excluded?.has(docId));
  // An owed canvas's documents are answered here, never sent.
  const asked = exchanges.filter(({ owed }) => !owed);
  const replies =
    asked.length === 0
      ? []
      : await deps.requests.send(
          asked.map(({ docId, doc }) => ({
            docId,
            message: syncStep1Message(doc),
          })),
          { priority: options.priority },
          options.signal
        );
  const rows: DeviceRow[] = [];
  for (const [index, exchange] of asked.entries()) {
    const reply = replyAt(replies, index);
    exchange.status = reply.status;
    if (reply.status !== "ok") {
      continue;
    }
    for (const message of reply.replies) {
      const parsed = parseReply(exchange.docId, message);
      if (parsed.type === "step1") {
        exchange.serverState = parsed.stateVector;
      } else if (applyAnswer(exchange.docId, exchange.doc, parsed.update)) {
        (exchange.marked === null ? rows : exchange.heldRows).push({
          docId: exchange.docId,
          rowKey: exchangeRowKey(crypto.randomUUID()),
          bytes: parsed.update.slice(),
          acked: true,
        });
      }
    }
  }
  await whenRowsCommitted(deps.queue, rows, options.signal);
  for (const exchange of exchanges) {
    if (exchange.status === "deleted" && !exchange.owed) {
      await deps.onDeleted(exchange.docId);
    } else if (exchange.status === "refused") {
      // The server refuses Updates, not SyncStep1s; nothing was carried.
      console.warn(
        `flow: the server refused the SyncStep1 of ${exchange.docId}`
      );
      continue;
    }
    if (!waitsForAnswer(exchange)) {
      exchanged.add(exchange.docId);
    }
  }
  return exchanges;
}

/** The history ids of the canvases answered here, less those exchanged since the stream opened, already in this exchange, or excluded. */
function historiesOf(
  exchanged: ReadonlySet<string>,
  exchanges: readonly Exchange[],
  options: ExchangeDocsOptions
): string[] {
  const ids = new Set<string>();
  for (const { docId, doc, status } of exchanges) {
    const parsed = parseDocId(docId);
    if (status !== "ok" || parsed?.kind !== "canvas") {
      continue;
    }
    for (const historyId of canvasHistoryDocIds(parsed.canvasId, doc)) {
      if (!(exchanged.has(historyId) || options.excluded?.has(historyId))) {
        ids.add(historyId);
      }
    }
  }
  return [...ids];
}

/**
 * Makes pull-only every history whose node its canvas lacks: the canvas's
 * copy pulled in this call, else its live copy when one is open, else the
 * copy its rows hold (`q:` rows included, as the removal handler looks).
 * Such a history may be one the server's cleanup removed (§11), whose empty
 * SyncStep1 an Update would answer with the whole history: the listing and
 * the removal handler decide it instead. A canvas whose rows cannot be read
 * is logged once and shows no node, so its histories are only pulled.
 */
async function pullOnlyWithoutNode(
  deps: ExchangeDocsDeps,
  exchanges: readonly Exchange[]
): Promise<void> {
  const canvases = new Map<string, Y.Doc>();
  for (const { docId, doc, status } of exchanges) {
    if (status === "ok" && parseDocId(docId)?.kind === "canvas") {
      canvases.set(docId, doc);
    }
  }
  for (const exchange of exchanges) {
    const parsed = parseDocId(exchange.docId);
    if (exchange.held || exchange.status !== "ok" || !isHistoryDocId(parsed)) {
      continue;
    }
    const canvasId = canvasDocId(parsed.canvasId);
    let canvas = canvases.get(canvasId) ?? deps.live.get(canvasId);
    if (canvas === null) {
      try {
        canvas = (
          await loadDocFromRows(
            deps.db.transaction(SYNC_ROWS_STORE),
            canvasId,
            { held: true }
          )
        ).doc;
      } catch (error) {
        // Rows that cannot be read show no node: the history is only pulled.
        console.warn(
          `flow: the rows of ${canvasId} could not be read; its histories are only pulled`,
          error
        );
        canvas = new Y.Doc();
      }
      canvases.set(canvasId, canvas);
    }
    if (!canvas.getMap(CANVAS_NODES).has(parsed.nodeId)) {
      exchange.held = true;
    }
  }
}

/**
 * Holds back the list's Update while a canvas has unsent rows the push will
 * send (`q:` rows: it never sends them) and this exchange does not carry, so
 * the list never reaches the server before a canvas it may name: the list
 * is then only pulled, and its rows wait for the push, which sends canvases
 * first. A canvas in `copiesOwed` (read in the same transaction) holds
 * nothing back: the server deleted it, and the list names it no more.
 */
async function holdBackList(
  deps: ExchangeDocsDeps,
  exchanges: readonly Exchange[]
): Promise<void> {
  const list = exchanges.find(({ docId }) => docId === LIST_DOC_ID);
  if (list === undefined || list.status !== "ok" || list.held) {
    return;
  }
  const carried = new Set(
    exchanges
      .filter(({ status, held }) => status === "ok" && !held)
      .map(({ docId }) => docId)
  );
  const tx = deps.db.transaction([SYNC_DOCS_STORE, SYNC_META_STORE]);
  const docs = tx.objectStore(SYNC_DOCS_STORE);
  const owed = await readCopiesOwed(tx);
  const unsent = await promisifyRequest(
    docs.index(SYNC_DOCS_UNSENT_INDEX).getAllKeys(IDBKeyRange.lowerBound(1))
  );
  for (const docId of unsent) {
    if (typeof docId !== "string" || carried.has(docId)) {
      continue;
    }
    const parsed = parseDocId(docId);
    if (parsed?.kind !== "canvas" || owed.has(parsed.canvasId)) {
      continue;
    }
    const counters: unknown = await promisifyRequest(docs.get(docId));
    if (isDocCounters(counters) && counters.held === 0) {
      list.held = true;
      return;
    }
  }
}

/**
 * Step 3 and the refusal of step 4: each server SyncStep1 answered with an
 * Update of what the server lacks from that same loaded copy, never for a
 * held document; a marked document's Update is its whole state as loaded
 * (`marked`), sent marked. `ok` acks exactly the `l:` rows the copy held;
 * `refused` re-keys them as `q:` rows. An empty Update with no unacked row
 * is not sent. Once the replies are stored, each marked document's held
 * rows are written (`writeHeldRows`), whatever its status, a document no
 * Update answered (`serverState` null) included; a send that rejects drops
 * them.
 */
async function answer(
  deps: ExchangeDocsDeps,
  exchanges: readonly Exchange[],
  options: ExchangeDocsOptions,
  outcomes: Map<string, DocExchangeOutcome>,
  exchanged: Set<string>
): Promise<void> {
  const answers = exchanges
    .flatMap((exchange) => {
      if (
        exchange.status !== "ok" ||
        exchange.held ||
        exchange.serverState === null
      ) {
        return [];
      }
      if (exchange.marked !== null) {
        return [{ exchange, update: exchange.marked, offline: true }];
      }
      const update = Y.encodeStateAsUpdate(exchange.doc, exchange.serverState);
      return isEmptyUpdate(update) && exchange.unsent === 0
        ? []
        : [{ exchange, update, offline: false }];
    })
    .sort(
      (first, second) =>
        updateSendOrder(first.exchange.docId) -
        updateSendOrder(second.exchange.docId)
    );
  if (answers.length > 0) {
    const replies = await deps.requests.send(
      answers.map(({ exchange, update, offline }) => ({
        docId: exchange.docId,
        message: updateMessage(update),
        offline,
        ...(exchange.sharedOrigin === undefined
          ? {}
          : { sharedOrigin: exchange.sharedOrigin }),
      })),
      { priority: options.priority },
      options.signal
    );
    const statuses = answers.map(({ exchange }, index) => ({
      docId: exchange.docId,
      rowKeys: exchange.localKeys,
      status: replyAt(replies, index).status,
    }));
    for (const { docId, status } of statuses) {
      if (status !== "ok") {
        outcomes.set(docId, status);
      }
    }
    await storeUpdateReplies(deps, statuses);
  }
  await writeHeldRows(
    deps,
    exchanges.filter((exchange) => waitsForAnswer(exchange) && !exchange.held),
    options,
    exchanged
  );
}

/** How a document stands once its answer is stored, before the Updates are answered. */
function pulledOutcome(exchange: Exchange): DocExchangeOutcome {
  if (exchange.status !== "ok") {
    return exchange.status;
  }
  return exchange.held ? "pulled" : "ok";
}

/**
 * Exchanges a set of documents together (sync spec §8, "The exchange of one
 * document"), always from their committed rows, never from a live copy,
 * which is first brought up to the rows (§6):
 * 1. the SyncStep1s, the list first, then the others in the order given;
 * 2. each SyncStep2 applied to the loaded copy; one that integrated something
 *    is written as an acked `x:` row, which the client's `committed` applies
 *    to the live copy and relays once it commits (`applyExchangeRows`);
 * 3. the Updates answering the server's SyncStep1s of the documents given,
 *    canvases first, the list's held back to the end;
 * 4. once the canvases' answers are stored, their histories ("A canvas's
 *    histories": every history id of every node the canvas holds then,
 *    less the ids in `deps.exchanged` and `options.excluded`), the same way,
 *    `SYNC_MAX_STEP1` ids at a time: each chunk is pulled and its Updates
 *    answered before the next is loaded, so at most that many loaded
 *    histories are held at once; the list's Update goes with the last.
 * An Update round (steps 3 and 4): `ok` acks the `l:` rows
 *    each loaded copy held, `refused` re-keys them as `q:` rows, logs and
 *    calls `onRefused`; a held document (`q:` rows) is only pulled, and so
 *    is a history whose node its canvas lacks (the canvas's copy pulled
 *    here, else its live copy, else its rows): the listing and the removal
 *    handler decide it, so a history the server removed is not sent back;
 *    the list's Update is held back (the list only pulled) while a canvas
 *    has unsent rows the push will send and this exchange does not carry,
 *    so the list never reaches the server before a canvas it names.
 * A document in `options.excluded` is brought up to its rows but not
 * exchanged, whether given or found by the canvas step.
 * `deleted`, to a SyncStep1 or an Update, goes to `onDeleted`. A document
 * of a canvas in `copiesOwed` (versions spec §2, the owed copy) is not sent:
 * it answers `deleted` without `onDeleted` (it is owed already), so a wait
 * on it counts it current, and it holds back no list. Every
 * document whose answer is stored joins `deps.exchanged` as it was when the
 * call began, so an exchange answered after a newer `open` replaced the set
 * adds nothing to that open's. A document offline-changed when loaded
 * (versions spec §2, `markedCopy`) sends its whole state as loaded, marked,
 * as its Update; its SyncStep2 is applied to the loaded copy at once, but
 * its `x:` row is written, and it joins `exchanged`, only once the marked
 * Update's replies are stored (or, made only to pull, right after that
 * decision), so no `x:` row of the merge is in the rows before the copy
 * reached the server; a send that rejects drops that row, and the next
 * exchange pulls the answer again. Answers each
 * document's outcome, histories included, once every step is done; a failed
 * request rejects with its error, leaving what was already stored.
 */
export async function exchangeDocs(
  deps: ExchangeDocsDeps,
  docIds: readonly string[],
  options: ExchangeDocsOptions
): Promise<Map<string, DocExchangeOutcome>> {
  try {
    return await exchangeLoadedDocs(deps, docIds, options);
  } catch (error) {
    if (options.mode !== undefined || !isSyncUpgradeRequired(error)) {
      throw error;
    }
    return await exchangeLoadedDocs(deps, docIds, {
      ...options,
      mode: "pull-only",
    });
  }
}

async function exchangeLoadedDocs(
  deps: ExchangeDocsDeps,
  docIds: readonly string[],
  options: ExchangeDocsOptions
): Promise<Map<string, DocExchangeOutcome>> {
  const unique = [...new Set(docIds)];
  const ordered = [
    ...unique.filter((docId) => docId === LIST_DOC_ID),
    ...unique.filter((docId) => docId !== LIST_DOC_ID),
  ];
  const { exchanged } = deps;
  const first = await pull(deps, ordered, options, exchanged);
  const historyIds = historiesOf(exchanged, first, options).filter(
    (id) => !unique.includes(id)
  );
  await pullOnlyWithoutNode(deps, first);
  // No Update follows for a marked document made only to pull.
  await writeHeldRows(
    deps,
    first.filter((exchange) => waitsForAnswer(exchange) && exchange.held),
    options,
    exchanged
  );
  await holdBackList(deps, first);
  const outcomes = new Map(
    first.map((exchange) => [exchange.docId, pulledOutcome(exchange)])
  );
  // The list's Update goes last, after every canvas's and history's.
  const list = first.filter(({ docId }) => docId === LIST_DOC_ID);
  const given = first.filter(({ docId }) => docId !== LIST_DOC_ID);
  await answer(
    deps,
    historyIds.length > 0 ? given : first,
    options,
    outcomes,
    exchanged
  );
  for (let start = 0; start < historyIds.length; start += SYNC_MAX_STEP1) {
    const chunk = await pull(
      deps,
      historyIds.slice(start, start + SYNC_MAX_STEP1),
      options,
      exchanged
    );
    for (const exchange of chunk) {
      outcomes.set(exchange.docId, pulledOutcome(exchange));
    }
    const last = start + SYNC_MAX_STEP1 >= historyIds.length;
    await answer(
      deps,
      last ? [...chunk, ...list] : chunk,
      options,
      outcomes,
      exchanged
    );
  }
  return outcomes;
}
