import { promisifyRequest } from "idb-keyval";
import { isRecord } from "@/utils/isRecord";
import { SYNC_META_COPIES_OWED_KEY, SYNC_META_STORE } from "./constants";

/** The owed copies a stored `meta.copiesOwed` holds; null when it is not a record of id lists. */
function owedCopies(value: unknown): Map<string, string[]> | null {
  if (!isRecord(value)) {
    return null;
  }
  const owed = new Map<string, string[]>();
  for (const [canvasId, docIds] of Object.entries(value)) {
    if (!Array.isArray(docIds)) {
      return null;
    }
    const ids: string[] = [];
    for (const docId of docIds) {
      if (typeof docId !== "string") {
        return null;
      }
      ids.push(docId);
    }
    owed.set(canvasId, ids);
  }
  return owed;
}

/**
 * The copies this device owes the server (versions spec §2, "A canvas
 * deleted elsewhere"; `meta.copiesOwed`): canvas id → the ids of its
 * documents still owed, read through the caller's transaction over `meta`.
 * None on a new database. A value that is not a record of id lists reads as
 * none and is logged, so a damaged entry never keeps a canvas owed forever.
 */
export async function readCopiesOwed(
  tx: IDBTransaction,
  options?: { strict?: boolean }
): Promise<Map<string, string[]>> {
  const value: unknown = await promisifyRequest(
    tx.objectStore(SYNC_META_STORE).get(SYNC_META_COPIES_OWED_KEY)
  );
  if (value === undefined) {
    return new Map();
  }
  const owed = owedCopies(value);
  if (owed === null) {
    if (options?.strict) {
      throw new Error("The saved copies owed record is unreadable");
    }
    console.warn(
      `flow: meta ${SYNC_META_COPIES_OWED_KEY} is not a record of document ids; reading it as none`,
      value
    );
    return new Map();
  }
  return owed;
}
