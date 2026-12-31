import { promisifyRequest } from "idb-keyval";
import {
  SYNC_META_MOVED_KEY,
  SYNC_META_OFFER_DUE_KEY,
  SYNC_META_OFFERED_UP_TO_KEY,
  SYNC_META_STORE,
} from "./constants";
import { inRowsTransaction } from "./inRowsTransaction";
import { isOfferCounter } from "./isOfferCounter";

/** What an adoption's `noteAdoption` writes for `moved`: a list of legacy canvas ids. */
function isMovedIds(value: unknown): boolean {
  return Array.isArray(value) && value.every((id) => typeof id === "string");
}

/**
 * The device's daily pass's repair of the person's `meta` (sync spec §6;
 * the later-parts note: a malformed `meta.moved` makes every adoption throw,
 * and nothing repairs it), in one transaction:
 * - a `moved` that is not a list of ids is deleted, as on a new database.
 *   Every reader already reads it as none (`readSyncMoved`), so nothing a
 *   reader sees changes; an adoption, which threw on it, records its
 *   `movedFrom` again;
 * - an `offeredUpTo` that is not a counter becomes 0, and then an
 *   `offerDue` that is not a counter becomes `offeredUpTo` + 1. Readers read
 *   either malformed value as due (`readSyncOfferDue`), and the repaired
 *   values read as due too (a well-formed `offerDue` is never below
 *   `offeredUpTo`, which a pass only ever raises to an `offerDue` it read),
 *   so no sign-out or `forget({ onlyIfClean })` goes ahead as though every
 *   file had been offered; an adoption, which threw on a malformed
 *   `offerDue`, raises it, and the next offer pass that asks about every
 *   reference records it.
 * Each repair is logged with the value it replaced. Answers which it
 * repaired; well-formed and absent values are left exactly as they are.
 */
export async function repairSyncMeta(
  db: IDBDatabase
): Promise<{ moved: boolean; offerDue: boolean; offeredUpTo: boolean }> {
  return await inRowsTransaction(
    db,
    async (tx) => {
      const meta = tx.objectStore(SYNC_META_STORE);
      const [moved, offerDue, offeredUpTo] = await Promise.all([
        promisifyRequest<unknown>(meta.get(SYNC_META_MOVED_KEY)),
        promisifyRequest<unknown>(meta.get(SYNC_META_OFFER_DUE_KEY)),
        promisifyRequest<unknown>(meta.get(SYNC_META_OFFERED_UP_TO_KEY)),
      ]);
      const repaired = {
        moved: moved !== undefined && !isMovedIds(moved),
        offerDue: offerDue !== undefined && !isOfferCounter(offerDue),
        offeredUpTo: offeredUpTo !== undefined && !isOfferCounter(offeredUpTo),
      };
      if (repaired.moved) {
        console.warn(
          `flow: meta ${SYNC_META_MOVED_KEY} was not a list of ids; it is reset to none`,
          moved
        );
        await promisifyRequest(meta.delete(SYNC_META_MOVED_KEY));
      }
      const offered = isOfferCounter(offeredUpTo) ? offeredUpTo : 0;
      if (repaired.offeredUpTo) {
        console.warn(
          `flow: meta ${SYNC_META_OFFERED_UP_TO_KEY} was not a counter; it is reset to 0`,
          offeredUpTo
        );
        await promisifyRequest(meta.put(offered, SYNC_META_OFFERED_UP_TO_KEY));
      }
      if (repaired.offerDue) {
        console.warn(
          `flow: meta ${SYNC_META_OFFER_DUE_KEY} was not a counter; it is reset to ${SYNC_META_OFFERED_UP_TO_KEY} + 1, due`,
          offerDue
        );
        await promisifyRequest(meta.put(offered + 1, SYNC_META_OFFER_DUE_KEY));
      }
      return repaired;
    },
    [SYNC_META_STORE]
  );
}
