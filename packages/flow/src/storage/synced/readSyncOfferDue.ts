import { promisifyRequest } from "idb-keyval";
import {
  SYNC_META_OFFER_DUE_KEY,
  SYNC_META_OFFERED_UP_TO_KEY,
  SYNC_META_STORE,
} from "./constants";
import { isOfferCounter } from "./isOfferCounter";

/**
 * Whether an offer pass is due for the person (sync spec §6, `meta.offerDue`:
 * a counter each adoption raises and nothing deletes; `meta.offeredUpTo`: the
 * value a completed offer pass started with, §11), read through the caller's
 * transaction over `meta`: true while `offerDue` is above `offeredUpTo` (an
 * absent one reads as 0). A value of either that is not a counter, `null`
 * included, reads as due and is logged: a value that cannot be read never lets a sign-out or a
 * `forget` go ahead as though every file had been offered.
 */
export async function readSyncOfferDue(tx: IDBTransaction): Promise<boolean> {
  const meta = tx.objectStore(SYNC_META_STORE);
  const [offerDue, offeredUpTo] = await Promise.all([
    promisifyRequest<unknown>(meta.get(SYNC_META_OFFER_DUE_KEY)),
    promisifyRequest<unknown>(meta.get(SYNC_META_OFFERED_UP_TO_KEY)),
  ]);
  // Only an absent value reads as 0: a stored null is malformed.
  const due = offerDue === undefined ? 0 : offerDue;
  const offered = offeredUpTo === undefined ? 0 : offeredUpTo;
  if (!(isOfferCounter(due) && isOfferCounter(offered))) {
    console.warn(
      `flow: meta ${SYNC_META_OFFER_DUE_KEY} or ${SYNC_META_OFFERED_UP_TO_KEY} is not a counter; reading it as due`,
      { offerDue, offeredUpTo }
    );
    return true;
  }
  return due > offered;
}
