import { promisifyRequest } from "idb-keyval";
import { isStoredRow } from "./isStoredRow";
import type { StoredRow } from "./types";

/** The row under `[docId, rowKey]`, or null when there is none. */
export async function readStoredRow(
  store: IDBObjectStore,
  docId: string,
  rowKey: string
): Promise<StoredRow | null> {
  const value: unknown = await promisifyRequest(store.get([docId, rowKey]));
  if (value === undefined) {
    return null;
  }
  if (!isStoredRow(value)) {
    throw new Error(`The stored value of ${docId} ${rowKey} is not a row`);
  }
  return value;
}
