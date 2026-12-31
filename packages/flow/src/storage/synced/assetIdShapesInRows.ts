import { findAssetIdShapes } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import { isRecord } from "@/utils/isRecord";
import { SYNC_ROWS_STORE } from "./constants";
import { docRowsRange } from "./docRowsRange";

/** Lossy on purpose: row bytes are not text, but the hex ids in them survive. */
const lossy = new TextDecoder("utf-8");

/**
 * Every asset-id shape in the bytes of one document's rows, read through the
 * caller's transaction over `rows`: what a document that cannot be loaded
 * refers to (sync spec §11, "a document that fails to load is scanned with
 * `findAssetIdShapes` over its row bytes"; 3.2 §8). A stored value that is
 * not a row is skipped, and the rows beside it are still scanned. It counts
 * too much rather than too little.
 */
export async function assetIdShapesInRows(
  tx: IDBTransaction,
  docId: string
): Promise<Set<string>> {
  const values = await promisifyRequest<unknown[]>(
    tx.objectStore(SYNC_ROWS_STORE).getAll(docRowsRange(docId))
  );
  const found = new Set<string>();
  for (const value of values) {
    if (!(isRecord(value) && value.bytes instanceof Uint8Array)) {
      continue;
    }
    for (const assetId of findAssetIdShapes(lossy.decode(value.bytes))) {
      found.add(assetId);
    }
  }
  return found;
}
