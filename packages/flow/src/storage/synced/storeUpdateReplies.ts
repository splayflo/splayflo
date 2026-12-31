import { promisifyRequest } from "idb-keyval";
import { ackRows } from "./ackRows";
import { SYNC_DOCS_STORE } from "./constants";
import { inRowsTransaction } from "./inRowsTransaction";
import { isDocCounters } from "./isDocCounters";
import { refuseRows } from "./refuseRows";
import type { UpdateRepliesDeps, UpdateReply } from "./types";

/**
 * Settles the replies to Updates a request carried, an exchange's or a
 * push's (sync spec §8, "The exchange of one document" steps 3 and 4, and
 * "The push."). In one transaction, `ok` acks exactly the `l:` rows the
 * Update carried (a row a fold replaced, or one already acked, changes
 * nothing) and `refused` re-keys them as `q:` rows, and each `ok`
 * document's `docs` entry is read after the acks; once it commits, the `ok`
 * documents whose `unsent` is 0 go to `onAllAcked` (versions spec §2: a
 * demotion ends), each refusal is logged with `console.warn` and passed to
 * `onRefused`, and each `deleted` goes to the deletion handler, awaited;
 * then `onRepliesStored` is called (the client checks "sent out", versions
 * spec §2).
 */
export async function storeUpdateReplies(
  deps: UpdateRepliesDeps,
  replies: readonly UpdateReply[]
): Promise<void> {
  const retired = new Set<string>();
  const allAcked = await inRowsTransaction(deps.db, async (tx) => {
    const okDocIds: string[] = [];
    const docs = tx.objectStore(SYNC_DOCS_STORE);
    for (const { docId, rowKeys, status } of replies) {
      if (status !== "deleted") {
        const counters: unknown = await promisifyRequest(docs.get(docId));
        if (isDocCounters(counters) && counters.owedAcknowledged === true) {
          // An earlier ordinary send may answer after this copy was retired.
          retired.add(docId);
          continue;
        }
      }
      if (status === "ok") {
        await ackRows(tx, docId, rowKeys);
        okDocIds.push(docId);
      } else if (status === "refused") {
        await refuseRows(tx, docId, rowKeys);
      }
    }
    const counters = await Promise.all(
      okDocIds.map((docId) => promisifyRequest<unknown>(docs.get(docId)))
    );
    return okDocIds.filter((_, index) => {
      const entry = counters[index];
      return isDocCounters(entry) && entry.unsent === 0;
    });
  });
  if (allAcked.length > 0) {
    deps.onAllAcked?.(allAcked);
  }
  for (const { docId, status } of replies) {
    if (status === "refused" && !retired.has(docId)) {
      console.warn(
        `flow: the server refused a change to ${docId}; it stays on this device as q: rows`
      );
      deps.onRefused(docId);
    } else if (status === "deleted") {
      await deps.onDeleted(docId);
    }
  }
  deps.onRepliesStored?.();
}
