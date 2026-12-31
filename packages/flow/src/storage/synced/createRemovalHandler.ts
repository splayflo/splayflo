import { CANVAS_NODES, canvasDocId, parseDocId } from "@splayflo/sync";
import type { StorageTimers } from "@/storage/types";
import { SYNC_BATCH_RETRY_MAX_MS, SYNC_ROWS_STORE } from "./constants";
import type {
  CanvasMaintenance,
  CheckCanvasMaintenance,
} from "./createCanvasPresence";
import { dropDocRows } from "./dropDocRows";
import { exchangeDocs } from "./exchangeDocs";
import { inRowsTransaction } from "./inRowsTransaction";
import { isHistoryDocId } from "./isHistoryDocId";
import { loadDocFromRows } from "./loadDocFromRows";
import type { RemovalHandler, RemovalHandlerDeps } from "./types";

/**
 * Whether the canvas holds the node: in its live copy when one is open, else
 * in every row of it, `q:` rows included; null, logged, when those rows
 * cannot be read (a malformed row).
 */
async function canvasHoldsNode(
  deps: RemovalHandlerDeps,
  canvasId: string,
  nodeId: string
): Promise<boolean | null> {
  const docId = canvasDocId(canvasId);
  const live = deps.exchange.live.get(docId);
  if (live !== null) {
    return live.getMap(CANVAS_NODES).has(nodeId);
  }
  try {
    const { doc } = await loadDocFromRows(
      deps.exchange.db.transaction(SYNC_ROWS_STORE),
      docId,
      { held: true }
    );
    return doc.getMap(CANVAS_NODES).has(nodeId);
  } catch (error) {
    console.warn(
      `flow: the rows of ${docId} could not be read; its node's history keeps waiting for the removal handler`,
      error
    );
    return null;
  }
}

/** Both signals: the exchange stops when either aborts. */
function eitherSignal(
  first: AbortSignal | undefined,
  second: AbortSignal | undefined
): AbortSignal | undefined {
  if (first === undefined || second === undefined) {
    return first ?? second;
  }
  return AbortSignal.any([first, second]);
}

/**
 * The removal handler (sync spec §8), for a `removed` event and an entry
 * listed `removed`: an orphan history the server's cleanup removed. The
 * caller runs it only against a current canvas (`judge` at once for an event
 * once caught up; `defer`, then `judgeWaiting`, for an event before that and
 * for a listed entry until the catch-up has stored its canvases' answers).
 * A judgment looks for the node in the canvas's live copy when one is open,
 * else in every row of the canvas, `q:` rows included. Missing: the history's
 * live copy is closed, then its rows and `docs` entry are dropped. There (an
 * undo brought it back): the history is exchanged; the server's copy is
 * empty, so the device sends it whole and the server starts it afresh (§4),
 * and the push is scheduled for rows the wait held back (`deps.signal`, the
 * client's lifetime, stops that exchange, and so does the signal given to
 * `judgeWaiting`). A history stays in `waiting` (the push skips it, an
 * exchange's canvas step excludes it) until its judgment has finished; a
 * judgment that fails leaves it there, and so does one whose canvas's rows
 * cannot be read: that is no proof the node is gone, so nothing is dropped
 * or sent, the judgment resolves (logged), and `judgeWaiting` answers it
 * among the undecided, so the catch-up keeps its cursor short of the
 * history's entry and the next catch-up, after a reload too, lists and
 * judges it again.
 */
export function createRemovalHandler(
  deps: RemovalHandlerDeps & {
    withMaintenance?: CanvasMaintenance;
    timers?: StorageTimers;
  }
): RemovalHandler {
  const waiting = new Set<string>();
  const judging = new Map<string, Promise<void>>();
  const retries = new Map<string, () => void>();
  deps.signal?.addEventListener(
    "abort",
    () => {
      for (const cancel of retries.values()) {
        cancel();
      }
      retries.clear();
    },
    { once: true }
  );

  const retry = (docId: string) => {
    if (
      deps.timers === undefined ||
      deps.signal?.aborted ||
      retries.has(docId)
    ) {
      return;
    }
    retries.set(
      docId,
      deps.timers.start(() => {
        retries.delete(docId);
        if (waiting.has(docId)) {
          judge(docId).catch((error: unknown) => {
            console.warn(
              "flow: an orphan history still could not be reconciled",
              error
            );
            retry(docId);
          });
        }
      }, SYNC_BATCH_RETRY_MAX_MS)
    );
  };

  const run = async (docId: string, signal?: AbortSignal): Promise<void> => {
    const parsed = parseDocId(docId);
    if (!isHistoryDocId(parsed)) {
      waiting.delete(docId);
      console.warn(
        `flow: a removal of ${docId}, which is no history, is ignored`
      );
      return;
    }
    waiting.add(docId);
    const holds = await canvasHoldsNode(deps, parsed.canvasId, parsed.nodeId);
    if (holds === null) {
      return;
    }
    if (holds) {
      await exchangeDocs(deps.exchange, [docId], {
        priority: "normal",
        signal: eitherSignal(deps.signal, signal),
      });
      waiting.delete(docId);
      deps.schedulePush();
      return;
    }
    const drop = async (check?: CheckCanvasMaintenance) => {
      deps.closeLive(docId);
      await inRowsTransaction(
        deps.exchange.db,
        (tx) => dropDocRows(tx, docId),
        [],
        check
      );
      waiting.delete(docId);
    };
    if (deps.withMaintenance === undefined) {
      await drop();
    } else {
      const guarded = await deps.withMaintenance(
        parsed.canvasId,
        async (check) => {
          if (
            (await canvasHoldsNode(deps, parsed.canvasId, parsed.nodeId)) ===
            false
          ) {
            await drop(check);
          }
        }
      );
      if (!guarded.ran || waiting.has(docId)) {
        retry(docId);
      }
    }
  };

  const judge = (docId: string, signal?: AbortSignal): Promise<void> => {
    const known = judging.get(docId);
    if (known !== undefined) {
      return known;
    }
    const judgment = run(docId, signal).finally(() => {
      judging.delete(docId);
    });
    judging.set(docId, judgment);
    return judgment;
  };

  return {
    waiting,
    awaiting: (docId) => waiting.has(docId),
    defer: (docId) => {
      waiting.add(docId);
    },
    judge: (docId) => judge(docId),
    judgeWaiting: async (signal) => {
      const undecided = new Set<string>();
      for (const docId of [...waiting]) {
        signal?.throwIfAborted();
        await judge(docId, signal);
        // Resolved yet still waiting: its canvas could not be read (or an
        // event deferred it again meanwhile), so it is not decided.
        if (waiting.has(docId)) {
          undecided.add(docId);
        }
      }
      return undecided;
    },
  };
}
