import { SyncRemoteError } from "@/storage/errors";
import type { SyncChangesAnswer, SyncListing, SyncRemote } from "./types";

/**
 * Catch-up step 3.1's listing (sync spec §8): `changes(cursor, storeId)`,
 * page after page, each later page asked with `since` set to the last
 * document's `lastSeq` (§4) and the `storeId` the first page answered.
 * `reset` is read from the first page only; a reset lists again from 0 with
 * the `storeId` it answered, and that listing's first page is the one whose
 * `headSeq` and `storeId` the cursor takes. A document named on two pages is
 * listed once, with the later page's entry. A page naming a world other than
 * the one the `open` matched rejects as `world-mismatch`; a page saying
 * `more` with no document rejects as `failed`.
 */
export async function listSyncChanges(
  remote: Pick<SyncRemote, "changes">,
  from: { cursor: number; storeId: string | null; world: string },
  signal: AbortSignal
): Promise<SyncListing> {
  const read = async (
    since: number,
    storeId: string | null
  ): Promise<SyncChangesAnswer> => {
    const page = await remote.changes(since, storeId, signal);
    if (page.world !== from.world) {
      throw new SyncRemoteError(
        "world-mismatch",
        `the listing names the world ${page.world}, not ${from.world}`,
        page.world
      );
    }
    return page;
  };
  const answered = await read(from.cursor, from.storeId);
  const first = answered.reset ? await read(0, answered.storeId) : answered;
  const docs = new Map(first.docs.map((doc) => [doc.docId, doc]));
  let page = first;
  while (page.more) {
    const last = page.docs.at(-1);
    if (last === undefined) {
      throw new SyncRemoteError(
        "failed",
        "a listing page says more but lists no document"
      );
    }
    page = await read(last.lastSeq, first.storeId);
    for (const doc of page.docs) {
      docs.set(doc.docId, doc);
    }
  }
  return {
    reset: answered.reset,
    storeId: first.storeId,
    headSeq: first.headSeq,
    docs: [...docs.values()],
  };
}
