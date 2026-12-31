import { CANVAS_NODES, parseDocId, REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import { NotCanvasWriterError } from "@/storage/errors";
import { SYNC_META_STORE, SYNC_ROWS_STORE } from "./constants";
import { loadDocFromRows } from "./loadDocFromRows";
import { loadDocFromUsableRows } from "./loadDocFromUsableRows";
import { localRowKey } from "./localRowKey";
import {
  type ExactGenerationTarget,
  targetIncarnationMatches,
} from "./readPendingGenerationTargets";
import type { TabLiveDocs, TabLiveDocsOptions } from "./types";
import {
  NATIVE_PROMPT_DRAFTS,
  type NativePromptDraftPair,
  watchNativePromptDrafts,
} from "./watchNativePromptDrafts";

type LiveDoc = {
  doc: Y.Doc;
  /** The canvas whose lease grants writes in this tab; null for the list, written always. */
  canvasId: string | null;
  /** The commit of the row queued for its last written local transaction. */
  lastRow: Promise<void> | null;
  historyCapture: {
    origin: Y.UndoManager;
    committed: Promise<void> | null;
  } | null;
  nodeRemovals: Set<{
    targets: readonly ExactGenerationTarget[];
    commits: Promise<void>[];
  }>;
  /**
   * A local transaction was made while its writes were off: the copy holds
   * structs no row carries, so every later row of it would depend on them.
   * It writes nothing more and closes once that transaction has ended.
   */
  diverged: boolean;
};

/** `close` ran before the load finished: the copy is destroyed and the open rejects. */
type OpeningState = { closed: boolean };

type Opening = { promise: Promise<Y.Doc>; state: OpeningState };

/**
 * A tab's live documents (sync spec §7, "The live documents of a tab"; §6,
 * "A live copy that opens" and "Loading"). Each document is loaded once from
 * its rows and the write queue, then kept until `close`, which destroys it
 * (Yjs drops its listeners with it). Updates reach it as the sync client and
 * the tab channel apply them (`get`), always through `Y.applyUpdate`, which is
 * never a local transaction and so writes no row. Every local transaction
 * (`transaction.local`: the bridge, undo, typing, a history write) is queued
 * as one unacked `l:` row inside Yjs's cleanup of it, the same turn, so a
 * `save` called right after joins its batch, while the session's `isOwner`
 * answers true (the list always): a lease is owner, or, in a writer session
 * that has owned, no lease is owner and every lease left is still opening
 * (a remount). Verified concurrent sessions each grant writes to their own
 * document. Beside a stale lease nothing is written. The
 * first local transaction while its writes are off marks the copy diverged:
 * no row holds it, it is logged, nothing more is written from the copy, and
 * the copy is closed in a microtask, once that transaction has ended (never
 * inside it), so the next open loads only the rows. The list, which the
 * start-up opens, skips a row Yjs cannot read when the server holds it
 * (`loadDocFromUsableRows`, logged); any other row that cannot be read
 * rejects the open.
 */
export function createTabLiveDocs({
  db,
  queue,
  checkRead,
  now = Date.now,
  isOwner,
}: TabLiveDocsOptions): TabLiveDocs {
  const docs = new Map<string, LiveDoc>();
  const openings = new Map<string, Opening>();
  const listeners = new Set<(docId: string) => void>();

  const writes = ({ canvasId }: LiveDoc): boolean =>
    queue !== undefined && (canvasId === null || isOwner(canvasId));

  const announce = (docId: string) => {
    for (const listener of [...listeners]) {
      try {
        listener(docId);
      } catch (error) {
        console.warn(`flow: a listener of ${docId}'s local rows threw`, error);
      }
    }
  };

  const keep = (docId: string, doc: Y.Doc, canvasId: string | null): void => {
    const live: LiveDoc = {
      doc,
      canvasId,
      lastRow: null,
      historyCapture: null,
      nodeRemovals: new Set(),
      diverged: false,
    };
    const promptChanges = new WeakMap<Y.Transaction, NativePromptDraftPair[]>();
    if (canvasId !== null && queue !== undefined) {
      const unwatch = watchNativePromptDrafts(doc, {
        draft(before, after, transaction) {
          const current = promptChanges.get(transaction) ?? [];
          current.push({ before, after });
          promptChanges.set(transaction, current);
          transaction.meta.set(NATIVE_PROMPT_DRAFTS, true);
        },
        remote: () => undefined,
      });
      doc.on("destroy", unwatch);
    }
    doc.on("update", (update, _origin, _doc, transaction) => {
      if (!transaction.local || live.diverged) {
        return;
      }
      if (queue === undefined || !writes(live)) {
        // A reader makes no local transaction (part F's reader bridge). One
        // that does leaves structs no row carries in this copy, so the copy
        // must never serve an owner: it is closed once the transaction ends.
        live.diverged = true;
        console.warn(
          `flow: a local change to ${docId} was made while this tab does not write it (not the canvas's owner); no row holds it, so its live copy closes`
        );
        queueMicrotask(() => {
          if (docs.get(docId) === live) {
            docs.delete(docId);
            doc.destroy();
          }
        });
        return;
      }
      const promptDrafts = promptChanges.get(transaction);
      live.lastRow = queue.enqueueRows([
        {
          docId,
          rowKey: localRowKey(now(), crypto.randomUUID()),
          bytes: update,
          acked: false,
          sharedOrigin: "native",
          ...(promptDrafts === undefined ? {} : { promptDrafts }),
        },
      ]);
      const capture = live.historyCapture;
      if (capture !== null && capture.origin === transaction.origin) {
        capture.committed = live.lastRow;
      }
      if (live.nodeRemovals.size > 0) {
        const nodes = doc.getMap(CANVAS_NODES);
        for (const [changed, keys] of transaction.changed) {
          if (!Object.is(changed, nodes)) {
            continue;
          }
          for (const removal of live.nodeRemovals) {
            if (
              removal.targets.some(
                (target) =>
                  keys.has(target.nodeId) &&
                  !targetIncarnationMatches(doc, target)
              )
            ) {
              removal.commits.push(live.lastRow);
            }
          }
        }
      }
      announce(docId);
    });
    docs.set(docId, live);
  };

  const load = async (
    docId: string,
    canvasId: string | null,
    state: OpeningState,
    transaction?: IDBTransaction
  ): Promise<Y.Doc> => {
    // The list opens at the start-up, and a list that cannot open stops the
    // tab for good: it opens from the rows it can read when the server holds
    // every row it cannot (logged).
    const tx =
      transaction ??
      db.transaction(
        checkRead === undefined
          ? SYNC_ROWS_STORE
          : [SYNC_ROWS_STORE, SYNC_META_STORE]
      );
    if (checkRead !== undefined) {
      await checkRead(tx);
    }
    const { doc } = await (queue === undefined
      ? loadDocFromRows
      : loadDocFromUsableRows)(tx, docId, { held: true });
    if (
      queue === undefined &&
      (doc.store.pendingStructs !== null || doc.store.pendingDs !== null)
    ) {
      doc.destroy();
      throw new Error(
        `The committed rows of ${docId} have missing dependencies`
      );
    }
    // The task the load's reads answered in: a batch that commits after
    // them still lists its rows here, and one that committed before them
    // was in what they read.
    for (const row of queue?.queuedRowsFor(docId) ?? []) {
      Y.applyUpdate(doc, row.bytes, REMOTE_ORIGIN);
    }
    if (state.closed) {
      doc.destroy();
      throw new Error(`The live document ${docId} was closed while it opened`);
    }
    keep(docId, doc, canvasId);
    return doc;
  };

  return {
    open: (docId, transaction) => {
      const live = docs.get(docId);
      if (live !== undefined) {
        return Promise.resolve(live.doc);
      }
      const pending = openings.get(docId);
      if (pending !== undefined) {
        return pending.promise;
      }
      const parsed = parseDocId(docId);
      if (parsed === null) {
        return Promise.reject(new Error(`Not a document id: ${docId}`));
      }
      const state: OpeningState = { closed: false };
      const opening: Opening = {
        promise: load(
          docId,
          parsed.kind === "list" ? null : parsed.canvasId,
          state,
          transaction
        ),
        state,
      };
      openings.set(docId, opening);
      const settled = () => {
        if (openings.get(docId) === opening) {
          openings.delete(docId);
        }
      };
      opening.promise.then(settled, settled);
      return opening.promise;
    },

    get: (docId) => docs.get(docId)?.doc ?? null,

    openIds: () => [...new Set([...docs.keys(), ...openings.keys()])],

    close: (docId) => {
      const pending = openings.get(docId);
      if (pending !== undefined) {
        pending.state.closed = true;
        openings.delete(docId);
      }
      const live = docs.get(docId);
      if (live !== undefined) {
        docs.delete(docId);
        live.doc.destroy();
      }
    },

    write: (docId, change) => {
      const live = docs.get(docId);
      if (live === undefined) {
        return Promise.reject(
          new Error(`The live document ${docId} is not open`)
        );
      }
      if (live.diverged) {
        return Promise.reject(
          new Error(
            `The live document ${docId} holds a change no row carries and is closing`
          )
        );
      }
      if (!writes(live)) {
        return Promise.reject(
          new NotCanvasWriterError(
            `This tab does not write ${docId}: its canvas's lease is not owner`
          )
        );
      }
      const before = live.lastRow;
      try {
        live.doc.transact(() => change(live.doc));
      } catch (error) {
        return Promise.reject(error);
      }
      return live.lastRow === before || live.lastRow === null
        ? Promise.resolve()
        : live.lastRow;
    },

    captureHistoryRow: (docId, step) => {
      const live = docs.get(docId);
      if (live?.doc !== step.doc || live.diverged || !writes(live)) {
        throw new NotCanvasWriterError(
          `This tab does not own the live copy of ${docId} for history`
        );
      }
      const capture: NonNullable<LiveDoc["historyCapture"]> = {
        origin: step.origin,
        committed: null,
      };
      live.historyCapture = capture;
      try {
        const applied = step.apply();
        if (applied && capture.committed === null) {
          throw new Error(`The history step for ${docId} did not queue a row`);
        }
        return { applied, committed: capture.committed };
      } finally {
        live.historyCapture = null;
      }
    },

    captureNodeRemovalRows: (docId, targets) => {
      const live = docs.get(docId);
      if (live === undefined || live.diverged || !writes(live)) {
        throw new NotCanvasWriterError(
          `This tab does not own the live copy of ${docId} for node deletion`
        );
      }
      const removal: {
        targets: readonly ExactGenerationTarget[];
        commits: Promise<void>[];
      } = {
        targets,
        commits: [],
      };
      live.nodeRemovals.add(removal);
      return () => {
        live.nodeRemovals.delete(removal);
        return removal.commits.length === 0
          ? null
          : Promise.all(removal.commits).then(() => undefined);
      };
    },

    onLocalRows: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
