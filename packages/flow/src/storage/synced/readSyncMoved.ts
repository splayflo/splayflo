import { promisifyRequest } from "idb-keyval";
import { SYNC_META_MOVED_KEY, SYNC_META_STORE } from "./constants";

/** The ids a stored `meta.moved` value holds; null when it is not a list of ids. */
function movedIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string") {
      return null;
    }
    ids.push(id);
  }
  return ids;
}

/**
 * The legacy canvas ids moved into the person's database, from `meta.moved`
 * (sync spec §6; §12, the question's step 3), in the order they moved: an
 * adoption's batch adds its `movedFrom` once (`writeRowBatch`). None on a new
 * database. A value that is not a list of ids reads as none and is logged:
 * the move then prepares the canvas again, and its adoption fails on the same
 * value, so the legacy copy stays where it is.
 */
export async function readSyncMoved(
  db: IDBDatabase
): Promise<readonly string[]> {
  const value: unknown = await promisifyRequest(
    db
      .transaction(SYNC_META_STORE)
      .objectStore(SYNC_META_STORE)
      .get(SYNC_META_MOVED_KEY)
  );
  if (value === undefined) {
    return [];
  }
  const ids = movedIds(value);
  if (ids === null) {
    console.warn(
      `flow: meta ${SYNC_META_MOVED_KEY} is not a list of ids; reading it as none`,
      value
    );
    return [];
  }
  return ids;
}
