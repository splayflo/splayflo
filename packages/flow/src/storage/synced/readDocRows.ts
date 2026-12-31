import { promisifyRequest } from "idb-keyval";
import { docRowsRange } from "./docRowsRange";
import { isStoredRow } from "./isStoredRow";
import type { StoredRow } from "./types";

/** Every row of one document with its key, in key order: `f` first, then `l:`, `q:`, `r:`, `x:`. */
export async function readDocRows(
  store: IDBObjectStore,
  docId: string
): Promise<{ rowKey: string; row: StoredRow }[]> {
  const range = docRowsRange(docId);
  const [keys, values] = await Promise.all([
    promisifyRequest(store.getAllKeys(range)),
    promisifyRequest<unknown[]>(store.getAll(range)),
  ]);
  return keys.map((key, index) => {
    const rowKey = Array.isArray(key) ? key[1] : undefined;
    const row = values[index];
    if (typeof rowKey !== "string" || !isStoredRow(row)) {
      throw new Error(
        `The rows store holds something that is not a row in ${docId}`
      );
    }
    return { rowKey, row };
  });
}
