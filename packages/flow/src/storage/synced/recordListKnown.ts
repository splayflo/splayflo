import { LIST_DOC_ID } from "@splayflo/sync";
import { SYNC_META_STORE } from "./constants";
import { inRowsTransaction } from "./inRowsTransaction";
import type { DocExchangeOutcome } from "./types";
import { writeSyncMeta } from "./writeSyncMeta";

/**
 * Records `meta.listKnown` (sync spec §6: the list document has been
 * exchanged at least once) when an exchange's outcomes hold the list
 * answered `ok` or `pulled`, and answers whether it did; any other outcome,
 * or none for the list, records nothing.
 */
export async function recordListKnown(
  db: IDBDatabase,
  outcomes: ReadonlyMap<string, DocExchangeOutcome>
): Promise<boolean> {
  const outcome = outcomes.get(LIST_DOC_ID);
  if (outcome !== "ok" && outcome !== "pulled") {
    return false;
  }
  await inRowsTransaction(db, (tx) => writeSyncMeta(tx, { listKnown: true }), [
    SYNC_META_STORE,
  ]);
  return true;
}
