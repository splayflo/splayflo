import { promisifyRequest } from "idb-keyval";
import { SYNC_META_REFUSED_FILES_KEY, SYNC_META_STORE } from "./constants";

/** The hashes a stored `meta.refusedFiles` value holds; null when it is not a list of strings. */
function refusedHashes(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const hashes: string[] = [];
  for (const hash of value) {
    if (typeof hash !== "string") {
      return null;
    }
    hashes.push(hash);
  }
  return hashes;
}

/**
 * The hashes the media route refused for good for the person (sync spec §6,
 * `meta.refusedFiles`; §11), in the order they were refused, read through
 * the caller's transaction over `meta`. None on a new database. A value that
 * is not a list of strings reads as none and is logged; the next refusal
 * writes a fresh list over it (`addSyncRefusedFile`).
 */
export async function readSyncRefusedFiles(
  tx: IDBTransaction
): Promise<readonly string[]> {
  const value: unknown = await promisifyRequest(
    tx.objectStore(SYNC_META_STORE).get(SYNC_META_REFUSED_FILES_KEY)
  );
  if (value === undefined) {
    return [];
  }
  const hashes = refusedHashes(value);
  if (hashes === null) {
    console.warn(
      `flow: meta ${SYNC_META_REFUSED_FILES_KEY} is not a list of hashes; reading it as none`,
      value
    );
    return [];
  }
  return hashes;
}
