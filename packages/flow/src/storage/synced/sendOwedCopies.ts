import { type ExchangeReply, parseDocId, updateMessage } from "@splayflo/sync";
import * as Y from "yjs";
import { SyncRemoteError } from "@/storage/errors";
import { clearOwedDoc } from "./clearOwedDoc";
import { SYNC_META_STORE, SYNC_ROWS_STORE } from "./constants";
import { inRowsTransaction } from "./inRowsTransaction";
import { isWithinRequestBody } from "./isWithinRequestBody";
import { loadDocFromRows } from "./loadDocFromRows";
import { planSyncRequests } from "./planSyncRequests";
import { readCopiesOwed } from "./readCopiesOwed";
import type { OwedCopyDeps, SendMessage } from "./types";
import { writeCopiesOwed } from "./writeCopiesOwed";

/** The canvas document first, the histories after, each kept in its order. */
function canvasFirst(docIds: readonly string[]): string[] {
  const isCanvas = (docId: string) => parseDocId(docId)?.kind === "canvas";
  return [...docIds.filter(isCanvas), ...docIds.filter((id) => !isCanvas(id))];
}

/**
 * One owed canvas's documents read in one readonly transaction over `rows`,
 * each whole (`Y.encodeStateAsUpdate` of its rows less `q:` rows) and marked;
 * a document whose rows cannot be read or encoded, or whose message alone is
 * larger than one request may carry, is left out and logged.
 */
async function readOwedCopy(
  deps: OwedCopyDeps,
  docIds: readonly string[]
): Promise<{ messages: SendMessage[]; leftOut: string[] }> {
  const tx = deps.db.transaction(SYNC_ROWS_STORE);
  const messages: SendMessage[] = [];
  const leftOut: string[] = [];
  for (const docId of canvasFirst(docIds)) {
    try {
      const { doc } = await loadDocFromRows(tx, docId, { held: false });
      const message: SendMessage = {
        docId,
        message: updateMessage(Y.encodeStateAsUpdate(doc)),
        offline: true,
      };
      doc.destroy();
      if (isWithinRequestBody(message, deps.maxBodyBytes)) {
        messages.push(message);
      } else {
        console.warn(
          `flow: the owed copy of ${docId} is larger than one request may carry; it is left out`
        );
        leftOut.push(docId);
      }
    } catch (error) {
      console.warn(
        `flow: the owed copy of ${docId} could not be read; it is left out`,
        error
      );
      leftOut.push(docId);
    }
  }
  return { messages, leftOut };
}

/** Clears the documents of one canvas, answered or left out, in one transaction; calls `dropOwed` once the canvas's last one is cleared. */
async function clearDocs(
  deps: OwedCopyDeps,
  canvasId: string,
  docIds: readonly string[]
): Promise<void> {
  if (docIds.length === 0) {
    return;
  }
  const last = await inRowsTransaction(
    deps.db,
    async (tx) => {
      let cleared = false;
      for (const docId of docIds) {
        cleared =
          (await clearOwedDoc(tx, canvasId, docId, deps.deferOwedCleanup)) ||
          cleared;
      }
      return cleared;
    },
    [SYNC_META_STORE]
  );
  if (last) {
    deps.dropOwed(canvasId);
  }
}

/**
 * Sends one planned request of a canvas's owed copy and clears each document
 * its reply answers. A 400 or a 413 sends a request of several documents
 * again one per request, and leaves a document sent alone out, logged; any
 * other failure rejects. The send counts in flight (`owedSending`) until
 * its outcome is stored: its release comes once the clear of what it
 * answered or left out has committed, and, after a 400 or a 413, once the
 * resends one per request (each counted itself) have settled, so the note
 * never sees no owed send in flight while `copiesOwed` still names the
 * documents this request answered or is about to send again.
 */
async function sendOwedRequest(
  deps: OwedCopyDeps,
  canvasId: string,
  messages: readonly SendMessage[],
  signal: AbortSignal
): Promise<void> {
  const release = deps.owedSending();
  try {
    if (await sendAndStore(deps, canvasId, messages, signal)) {
      for (const message of messages) {
        await sendOwedRequest(deps, canvasId, [message], signal);
      }
    }
  } finally {
    release();
  }
}

/**
 * `sendOwedRequest`'s send and the store of its outcome; answers whether its
 * messages are to be sent again one per request.
 */
async function sendAndStore(
  deps: OwedCopyDeps,
  canvasId: string,
  messages: readonly SendMessage[],
  signal: AbortSignal
): Promise<boolean> {
  let outcome: { replies: ExchangeReply[] } | { error: unknown };
  try {
    outcome = {
      replies: await deps.requests.send(
        messages,
        { priority: "normal", owed: true },
        signal
      ),
    };
  } catch (error) {
    outcome = { error };
  }
  if ("replies" in outcome) {
    await clearDocs(
      deps,
      canvasId,
      outcome.replies.map(({ docId }) => docId)
    );
    return false;
  }
  const { error } = outcome;
  // A 400 or a 413 refuses the body for good: sent again, it is refused again.
  if (
    !(
      error instanceof SyncRemoteError &&
      (error.status === 400 || error.status === 413)
    )
  ) {
    throw error;
  }
  if (messages.length > 1) {
    return true;
  }
  const docIds = messages.map(({ docId }) => docId);
  console.warn(
    `flow: the owed copy of ${docIds.join(", ")} was refused (${error.status}); it is left out`
  );
  await clearDocs(deps, canvasId, docIds);
  return false;
}

/** One canvas's owed copy: read, its left-out documents cleared, the rest sent. */
async function sendOwedCanvas(
  deps: OwedCopyDeps,
  canvasId: string,
  docIds: readonly string[],
  signal: AbortSignal
): Promise<void> {
  const { messages, leftOut } = await readOwedCopy(deps, docIds);
  await clearDocs(deps, canvasId, leftOut);
  for (const request of planSyncRequests(messages)) {
    await sendOwedRequest(deps, canvasId, request, signal);
  }
}

/** Takes a canvas whose entry names no document out of `copiesOwed`, and calls `dropOwed` when this call did. */
async function dropEmptyEntry(
  deps: OwedCopyDeps,
  canvasId: string
): Promise<void> {
  const dropped = await inRowsTransaction(
    deps.db,
    async (tx) => {
      const owed = await readCopiesOwed(tx);
      if (owed.get(canvasId)?.length !== 0) {
        return false;
      }
      owed.delete(canvasId);
      await writeCopiesOwed(tx, owed);
      return true;
    },
    [SYNC_META_STORE]
  );
  if (dropped) {
    console.warn(
      `flow: the copy owed of canvas ${canvasId} names no document; it is no longer owed`
    );
    deps.dropOwed(canvasId);
  }
}

/**
 * Sends every copy this device owes the server (versions spec §2, "The owed
 * copy"): for each canvas in `copiesOwed`, each document still owed, whole
 * and marked, canvas document first, in the requests `planSyncRequests`
 * makes of them (all of a canvas's in one when they fit, so the server saves
 * them in one transaction), one `requests.send(…, { owed: true })` per
 * request, with no wait for the catch-up's listing. Any status the server
 * answers for a document (`deleted`, `ok`, `refused`) answers it; a document
 * whose rows cannot be read or encoded, or that is too large for one
 * request, is left out and logged, and so is one a 400 or a 413 refuses
 * alone (a request of several is sent again one per request). Each document
 * answered or left out is cleared (`clearOwedDoc`) as its answer is stored,
 * so a retry or a reload sends only the rest; once a canvas's last is,
 * `dropOwed` is called, not awaited. A canvas whose entry names no document
 * leaves `copiesOwed` at once, logged, and `dropOwed` is called, so a bad
 * entry keeps nothing forever. `owedSending` counts each send in flight
 * until its outcome is stored. Any other failure (the network, a 500, a 503,
 * a 429) leaves that canvas's documents not answered owed, and the other
 * canvases are still sent; then the call rejects with the first such
 * failure. An abort rejects at once.
 */
export async function sendOwedCopies(
  deps: OwedCopyDeps,
  signal: AbortSignal
): Promise<void> {
  const owed = await readCopiesOwed(deps.db.transaction(SYNC_META_STORE));
  let failure: { error: unknown } | null = null;
  for (const [canvasId, docIds] of owed) {
    signal.throwIfAborted();
    if (docIds.length === 0) {
      await dropEmptyEntry(deps, canvasId);
      continue;
    }
    try {
      await sendOwedCanvas(deps, canvasId, docIds, signal);
    } catch (error) {
      // One canvas that keeps failing never holds the others back.
      failure ??= { error };
    }
  }
  if (failure !== null) {
    throw failure.error;
  }
}
