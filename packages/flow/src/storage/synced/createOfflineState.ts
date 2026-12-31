import { normalizeDeviceLabel } from "@splayflo/sync";
import { SYNC_DEMOTE_AFTER_FAILURES } from "./constants";
import type { OfflineState } from "./types";

/** Answers that demote a marked request's documents at once (versions spec §2, row 19). */
const DEMOTING_STATUSES: ReadonlySet<number> = new Set([400, 413]);
/** The answer counted toward the failure rule while the stream is up. */
const COUNTED_STATUS = 500;
/** The answer that starts a document's count over. */
const ANSWERED_STATUS = 200;

/**
 * The tab's offline state (versions spec §2, "The reconnect id" and
 * "Failure"; Decisions row 19), one per tab.
 *
 * - **The reconnect id** is minted at creation (page load) and again at a
 *   `lost` only when `noteSentOut()` was called since the last mint; the flag
 *   clears at each mint. So many failed reconnects, and a reconnect that drops
 *   before everything was sent, keep one id. `mark()` reads the device label
 *   at each call, normalized.
 * - **The failure rule** reads only marked reports that are not owed: 400 or
 *   413 demotes each document at once; 500 while the stream is up counts one
 *   for each, and the third in a row demotes; 200 starts each count over;
 *   every other status, and null (a network failure, an abort), changes
 *   nothing. `opened()` starts every count over.
 * - **The demoted set** is what both senders read: `demote` (the size
 *   check's, logged once per demotion), `undemote` (an owed canvas's
 *   documents), `acked` (a document whose rows are all acknowledged).
 */
export function createOfflineState(deps: {
  device: () => string;
  randomUUID?: () => string;
}): OfflineState {
  const randomUUID = deps.randomUUID ?? (() => crypto.randomUUID());
  let reconnectId = randomUUID();
  let sentOut = false;
  /** 500 answers in a row per document, while the stream was up. */
  const failures = new Map<string, number>();
  const demoted = new Set<string>();

  const demote = (docId: string, reason: string) => {
    failures.delete(docId);
    if (demoted.has(docId)) {
      return;
    }
    demoted.add(docId);
    console.warn(
      `flow: ${docId} is sent unmarked until its rows are all acknowledged: ${reason}`
    );
  };

  const end = (docIds: Iterable<string>) => {
    for (const docId of docIds) {
      demoted.delete(docId);
      failures.delete(docId);
    }
  };

  return {
    mark: () => ({
      reconnectId,
      device: normalizeDeviceLabel(deps.device()),
    }),
    noteSentOut: () => {
      sentOut = true;
    },
    lost: () => {
      if (sentOut) {
        reconnectId = randomUUID();
        sentOut = false;
      }
    },
    opened: () => {
      failures.clear();
    },
    settled: (report, streamUp) => {
      if (!report.offline || report.owed || report.status === null) {
        return;
      }
      const { status } = report;
      for (const docId of report.docIds) {
        if (DEMOTING_STATUSES.has(status)) {
          demote(docId, `the server answered ${status}`);
        } else if (status === ANSWERED_STATUS) {
          failures.delete(docId);
        } else if (status === COUNTED_STATUS && streamUp) {
          const count = (failures.get(docId) ?? 0) + 1;
          if (count >= SYNC_DEMOTE_AFTER_FAILURES) {
            demote(docId, `the server answered ${status} ${count} times`);
          } else {
            failures.set(docId, count);
          }
        }
      }
    },
    isDemoted: (docId) => demoted.has(docId),
    demote,
    undemote: end,
    acked: end,
  };
}
