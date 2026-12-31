import { REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import { loadDocFromUsableRows } from "./loadDocFromUsableRows";

/**
 * Brings a live copy up to the document's rows (sync spec §6, "A live copy is
 * brought up to the rows"): loads every row, `q:` rows included (the list
 * without a row it cannot read that the server holds:
 * `loadDocFromUsableRows`), and applies what they hold beyond the live
 * copy's state vector under `REMOTE_ORIGIN`.
 * Reads through the caller's transaction over `rows`; the live copy's own
 * changes not yet in a row stay as they are.
 */
export async function bringLiveCopyUpToRows(
  tx: IDBTransaction,
  docId: string,
  live: Y.Doc
): Promise<void> {
  const { doc } = await loadDocFromUsableRows(tx, docId, { held: true });
  Y.applyUpdate(
    live,
    Y.encodeStateAsUpdate(doc, Y.encodeStateVector(live)),
    REMOTE_ORIGIN
  );
}
