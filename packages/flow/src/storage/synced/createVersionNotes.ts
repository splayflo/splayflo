import { type ReconnectVersions, SYNC_RECONNECT_IDS_MAX } from "@splayflo/sync";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import { SyncRemoteError } from "@/storage/errors";
import type { StorageTimers } from "@/storage/types";
import { SYNC_NOTE_DELAY_MS } from "./constants";
import type { SyncRemote, VersionNotes, VersionsSaved } from "./types";

/**
 * The note after a reconnect (versions spec §2, "The note"), one per tab.
 *
 * - **The rule:** ask when "sent out" holds (`sentOut()` until
 *   `notSentOut()`), no owed send of this open is in flight
 *   (`owedSending()`'s count, which `opened()` starts over: a release of a
 *   send started before it is ignored), and a marked request was answered
 *   since the last ask (`markedAnswered`). It is checked when "sent out"
 *   turns true, `SYNC_NOTE_DELAY_MS` after each marked answer, when an
 *   owed send of this open ends while no such wait is pending, and once an
 *   ask answers (one ask at a time).
 * - **The ask** is `remote.reconnectVersions(world, { reconnectIds })` with
 *   the ids of the marked requests answered since the page loaded, the newest
 *   `SYNC_RECONNECT_IDS_MAX`. It reports, through `emit`, the canvases of
 *   the answer not reported yet: a live canvas once per (id, canvas), a
 *   deleted canvas once per page whatever its id; `emit` is called only when
 *   one of the two holds something new.
 * - **A failed ask** does not count as one: the rule runs again on a timer of
 *   its own at `nextPollDelayMs(failures)`, and `failures` starts over after
 *   an ask that answers. A failure the server did not call invalid is not
 *   logged.
 * - `close()` cancels every timer; nothing is asked or reported afterwards.
 */
export function createVersionNotes(deps: {
  remote: Pick<SyncRemote, "reconnectVersions">;
  world: () => string | null;
  timers: StorageTimers;
  signal: AbortSignal;
  emit: (saved: VersionsSaved) => void;
}): VersionNotes {
  /** The ids of the marked requests answered since the page loaded, in the order first answered. */
  const answeredIds: string[] = [];
  /** A marked request was answered since the last ask. */
  let unasked = false;
  let sentOut = false;
  /** Owed sends of this open still in flight. */
  let owedInFlight = 0;
  /** Moves at every `opened()`: a release from an earlier open counts nothing. */
  let openCount = 0;
  let asking = false;
  let failures = 0;
  let closed = false;
  let cancelRetry: (() => void) | null = null;
  const checks = new Set<() => void>();
  /** Each reported live canvas, as `<id> NUL <canvas>`. */
  const reportedLive = new Set<string>();
  const reportedDeleted = new Set<string>();

  const report = (answer: ReconnectVersions) => {
    const canvases: string[] = [];
    for (const { canvasId, reconnectIds } of answer.canvases) {
      for (const reconnectId of reconnectIds) {
        const key = `${reconnectId}\u0000${canvasId}`;
        if (!reportedLive.has(key)) {
          reportedLive.add(key);
          if (!canvases.includes(canvasId)) {
            canvases.push(canvasId);
          }
        }
      }
    }
    const deleted: string[] = [];
    for (const { canvasId } of answer.deleted) {
      if (!reportedDeleted.has(canvasId)) {
        reportedDeleted.add(canvasId);
        deleted.push(canvasId);
      }
    }
    if (canvases.length > 0 || deleted.length > 0) {
      deps.emit({ canvases, deleted });
    }
  };

  const check = () => {
    if (closed || asking || !sentOut || owedInFlight > 0 || !unasked) {
      return;
    }
    const world = deps.world();
    if (world === null) {
      return;
    }
    unasked = false;
    asking = true;
    deps.remote
      .reconnectVersions(
        world,
        { reconnectIds: answeredIds.slice(-SYNC_RECONNECT_IDS_MAX) },
        deps.signal
      )
      .then(
        (answer) => {
          asking = false;
          if (closed) {
            return;
          }
          failures = 0;
          cancelRetry?.();
          cancelRetry = null;
          report(answer);
          check();
        },
        (error: unknown) => {
          asking = false;
          if (closed) {
            return;
          }
          // It does not count as an ask.
          unasked = true;
          if (!(error instanceof SyncRemoteError) || error.kind === "invalid") {
            console.warn(
              "flow: the note's request for the versions a reconnect saved failed",
              error
            );
          }
          cancelRetry?.();
          cancelRetry = deps.timers.start(() => {
            cancelRetry = null;
            check();
          }, nextPollDelayMs(failures));
          failures += 1;
        }
      );
  };

  return {
    markedAnswered: (reconnectId) => {
      if (closed) {
        return;
      }
      if (!answeredIds.includes(reconnectId)) {
        answeredIds.push(reconnectId);
      }
      unasked = true;
      const timer: { cancel: () => void } = { cancel: () => undefined };
      timer.cancel = deps.timers.start(() => {
        checks.delete(timer.cancel);
        check();
      }, SYNC_NOTE_DELAY_MS);
      checks.add(timer.cancel);
    },
    owedSending: () => {
      const at = openCount;
      owedInFlight += 1;
      let released = false;
      return () => {
        if (released) {
          return;
        }
        released = true;
        if (at === openCount) {
          owedInFlight -= 1;
          // An ask a check passed over while this send was in flight is
          // made now, though the send ended with no marked answer; while a
          // marked answer's wait is still pending, that wait asks.
          if (checks.size === 0) {
            check();
          }
        }
      };
    },
    opened: () => {
      openCount += 1;
      owedInFlight = 0;
    },
    sentOut: () => {
      if (sentOut) {
        return;
      }
      sentOut = true;
      check();
    },
    notSentOut: () => {
      sentOut = false;
    },
    close: () => {
      closed = true;
      for (const cancel of checks) {
        cancel();
      }
      checks.clear();
      cancelRetry?.();
      cancelRetry = null;
    },
  };
}
