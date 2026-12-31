import { LIST_DOC_ID } from "@splayflo/sync";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import { SyncRemoteError } from "@/storage/errors";
import { exchangeDocs } from "./exchangeDocs";
import { matchSyncWorld } from "./matchSyncWorld";
import { recordListKnown } from "./recordListKnown";
import { runCatchUp } from "./runCatchUp";
import type {
  SyncDocEvent,
  SyncOpen,
  SyncOpenDeps,
  SyncOpenReport,
  SyncStreamEvent,
} from "./types";
import { withAbortableWebLock } from "./withAbortableWebLock";

/** One `open`'s sequence: aborted by the next `open`, a `lost`, `stop()` or `close()`. */
type OpenRun = {
  controller: AbortController;
  storeId: string;
  /** The world check has answered: events are passed on (`matched`) or dropped. */
  decided: boolean;
  matched: boolean;
  /** Events that arrived before the world check answered, in order. */
  held: SyncDocEvent[];
};

function stopReason(): DOMException {
  return new DOMException("The sync open was stopped", "AbortError");
}

/**
 * The stream's `open` and `lost` for one tab (sync spec §8, "On every
 * `open`", in this order):
 * 1. **The world** (§1): with none recorded, the `open`'s is recorded;
 *    another world stops everything (reported as `mismatch`): no event of
 *    the stream reaches `onEvent` and no request is sent until an `open`
 *    that matches. Events that arrive before the check answers wait for it.
 * 2. **The wanted documents** (the list and `live.openIds()`, with their
 *    canvases' histories) are exchanged at once, with a loader's priority;
 *    the exchange first brings each one's live copy up to its rows, before
 *    any request leaves, so **the live documents** (the same ids) are brought
 *    up even when the request fails. `exchange.exchanged` is replaced first
 *    by a new set: nothing exchanged before this `open` counts, and an
 *    exchange still running from before writes into the old one. Once their answers are
 *    stored, `wantedExchanged` hears their outcomes (the client's currency).
 * 3. **The catch-up** (`runCatchUp`) under the Web Lock
 *    `flow:sync-catchup:<personId>`, waited for; `catchingUp` is reported
 *    true only while this tab holds it and runs. A failure leaves the cursor,
 *    is logged when the request was `invalid` (or is no `SyncRemoteError`),
 *    reported to `onFailed`, and the catch-up runs again after 2.5's backoff
 *    (`nextPollDelayMs`), the lock released meanwhile.
 * 4. `caughtUp` is reported true, the push is scheduled, and the histories
 *    a `removed` event left waiting meanwhile are judged (with the run's
 *    signal); a judgment that fails is tried again after 2.5's backoff,
 *    until the next `open`, `lost` or `stop()`.
 * `listingRead()` is false from creation, and from every `open`, `lost` and
 * `stop()`, until the next catch-up has read every page of its listing, so
 * the push sends no history in the gap. A `lost` aborts the sequence and
 * reports `caughtUp` and `catchingUp` false; the next `open` runs it again.
 * `stop()` does the same until the next `open`; `close()` for good.
 */
export function createSyncOpen(deps: SyncOpenDeps): SyncOpen {
  const lockName = `flow:sync-catchup:${deps.personId}`;
  const { db } = deps.exchange;
  let run: OpenRun | null = null;
  let listingRead = false;
  let closed = false;

  const reportFor = (current: OpenRun, report: SyncOpenReport) => {
    if (run === current) {
      deps.report(report);
    }
  };

  const halt = () => {
    run?.controller.abort(stopReason());
    run = null;
    listingRead = false;
  };

  const failed = (current: OpenRun, error: unknown) => {
    if (current.controller.signal.aborted) {
      return;
    }
    if (!(error instanceof SyncRemoteError) || error.kind === "invalid") {
      console.warn(
        `flow: a sync request failed (${error instanceof SyncRemoteError ? "invalid request" : String(error)})`
      );
    }
    deps.onFailed(error);
  };

  /** Judges the histories left waiting, again after the backoff while that fails, until the run ends. */
  const judgeLeft = (current: OpenRun, failures: number) => {
    const { signal } = current.controller;
    deps.removal.judgeWaiting(signal).catch((error: unknown) => {
      if (signal.aborted) {
        return;
      }
      console.warn(
        "flow: a history waiting for the removal handler could not be judged; it is tried again after the backoff",
        error
      );
      const cancel = deps.timers.start(() => {
        signal.removeEventListener("abort", cancel);
        judgeLeft(current, failures + 1);
      }, nextPollDelayMs(failures));
      signal.addEventListener("abort", cancel, { once: true });
    });
  };

  const caughtUp = (current: OpenRun, pullOnly: boolean) => {
    reportFor(
      current,
      pullOnly ? { caughtUp: true, writesParked: true } : { caughtUp: true }
    );
    if (pullOnly) {
      return;
    }
    deps.push.schedule();
    if (deps.removal.waiting.size > 0) {
      judgeLeft(current, 0);
    }
  };

  const catchUp = (current: OpenRun, world: string, failures: number) => {
    const { signal } = current.controller;
    withAbortableWebLock(deps.locks, lockName, signal, async () => {
      signal.throwIfAborted();
      reportFor(current, { catchingUp: true });
      try {
        return await runCatchUp(
          {
            world,
            remote: deps.remote,
            exchange: deps.exchange,
            removal: deps.removal,
            wanted: deps.live.openIds,
            listingRead: () => {
              if (run === current) {
                listingRead = true;
              }
            },
            report: (report) => reportFor(current, report),
          },
          signal
        );
      } finally {
        reportFor(current, { catchingUp: false });
      }
    }).then(
      (result) => {
        if (!signal.aborted) {
          caughtUp(current, result === "pull-only");
        }
      },
      (error: unknown) => {
        if (signal.aborted) {
          return;
        }
        const cancel = deps.timers.start(() => {
          signal.removeEventListener("abort", cancel);
          catchUp(current, world, failures + 1);
        }, nextPollDelayMs(failures));
        signal.addEventListener("abort", cancel, { once: true });
        failed(current, error);
      }
    );
  };

  const sequence = async (current: OpenRun, world: string) => {
    const { signal } = current.controller;
    const answer = await matchSyncWorld(db, world);
    if (run !== current) {
      return;
    }
    deps.report({ world: answer });
    current.decided = true;
    const held = current.held;
    current.held = [];
    if (answer.kind !== "ok") {
      return;
    }
    current.matched = true;
    for (const event of held) {
      deps.onEvent(event);
    }
    try {
      const outcomes = await exchangeDocs(
        deps.exchange,
        [LIST_DOC_ID, ...deps.live.openIds()],
        { priority: "loader", signal, excluded: deps.removal.waiting }
      );
      if (run === current) {
        deps.wantedExchanged(outcomes);
      }
      if (await recordListKnown(db, outcomes)) {
        reportFor(current, { listKnown: true });
      }
    } catch (error) {
      failed(current, error);
    }
    if (!signal.aborted) {
      catchUp(current, answer.name, 0);
    }
  };

  const begin = (event: { world: string; storeId: string }) => {
    halt();
    const current: OpenRun = {
      controller: new AbortController(),
      storeId: event.storeId,
      decided: false,
      matched: false,
      held: [],
    };
    run = current;
    deps.exchange.exchanged = new Set();
    deps.report({
      announcedScope: { world: event.world, storeId: event.storeId },
      caughtUp: false,
      catchingUp: false,
    });
    sequence(current, event.world).catch((error: unknown) => {
      failed(current, error);
    });
  };

  return {
    receive: (event: SyncStreamEvent) => {
      if (closed) {
        return;
      }
      if (event.type === "open") {
        begin(event);
        return;
      }
      if (event.type === "lost") {
        halt();
        deps.report({ caughtUp: false, catchingUp: false });
        return;
      }
      if (run === null) {
        return;
      }
      if (run.matched) {
        deps.onEvent(event);
      } else if (!run.decided) {
        run.held.push(event);
      }
    },
    listingRead: () => listingRead,
    storeId: () => (run?.matched ? run.storeId : null),
    stop: () => {
      if (closed) {
        return;
      }
      halt();
      deps.report({ caughtUp: false, catchingUp: false });
    },
    close: () => {
      closed = true;
      halt();
    },
  };
}
