import { promisifyRequest } from "idb-keyval";
import { SYNC_META_LAST_OPENED_KEY, SYNC_META_STORE } from "./constants";

/**
 * The canvas the person last opened on this device, from the person's
 * `meta` (sync spec §6, §7 `lastOpened`); null when none is stored. A value
 * that is not a canvas id (another build's, or a damaged one) reads as none
 * and is logged.
 */
export async function readSyncLastOpened(
  db: IDBDatabase
): Promise<string | null> {
  const value: unknown = await promisifyRequest(
    db
      .transaction(SYNC_META_STORE)
      .objectStore(SYNC_META_STORE)
      .get(SYNC_META_LAST_OPENED_KEY)
  );
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string" || value === "") {
    console.warn(
      `flow: meta ${SYNC_META_LAST_OPENED_KEY} is malformed; reading it as unset`,
      value
    );
    return null;
  }
  return value;
}
