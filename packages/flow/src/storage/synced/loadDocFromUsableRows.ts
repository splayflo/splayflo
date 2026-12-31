import { LIST_DOC_ID } from "@splayflo/sync";
import type * as Y from "yjs";
import { loadDocFromRows } from "./loadDocFromRows";
import { loadDocSkippingUnreadableSentRows } from "./loadDocSkippingUnreadableSentRows";

/**
 * A document loaded from its rows as the tab's copies of it load: a live
 * copy's open and its bring-up, the exchange's copy, and a scratch copy
 * (sync spec §6). It is `loadDocFromRows`, except for the list, which skips a
 * row Yjs cannot read when the server holds it
 * (`loadDocSkippingUnreadableSentRows`, logged). So an unreadable list still
 * opens at the start-up, is exchanged (its state vector lacks what the
 * skipped rows held, so the server's answer brings it back) and takes a
 * move's entry, until the daily pass rebuilds its rows; that pass's search
 * for unreadable documents reads every row strictly. A list row it cannot
 * read that the server may not hold still throws. Both answer `waitingSince` as `loadDocFromRows` does.
 */
export async function loadDocFromUsableRows(
  tx: IDBTransaction,
  docId: string,
  { held }: { held: boolean }
): Promise<{ doc: Y.Doc; rowKeys: string[]; waitingSince: number | null }> {
  if (docId !== LIST_DOC_ID) {
    return await loadDocFromRows(tx, docId, { held });
  }
  const { doc, rowKeys, waitingSince } =
    await loadDocSkippingUnreadableSentRows(tx, docId, { held });
  return { doc, rowKeys, waitingSince };
}
