import { REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import { parseRowKey } from "./parseRowKey";
import type { CommittedRowsDeps, DeviceRow } from "./types";

/**
 * What the client's `committed` does with a batch's `x:` rows (sync spec §8,
 * "The exchange of one document", step 2): once the row has committed, it is
 * applied to the document's live copy, if one is open, under `REMOTE_ORIGIN`,
 * and relayed to the other tabs. Rows of other kinds are left alone. A row
 * Yjs refuses is logged and the rest still land; it is relayed all the same,
 * since another tab applies it in its own `try`.
 */
export function applyExchangeRows(
  rows: readonly DeviceRow[],
  { live, relay }: CommittedRowsDeps
): void {
  for (const { docId, rowKey, bytes } of rows) {
    if (parseRowKey(rowKey)?.kind !== "x") {
      continue;
    }
    const doc = live.get(docId);
    if (doc !== null) {
      try {
        Y.applyUpdate(doc, bytes, REMOTE_ORIGIN);
      } catch (error) {
        console.warn(
          `flow: the exchange row ${rowKey} of ${docId} could not be applied to the live copy`,
          error
        );
      }
    }
    relay(docId, bytes);
  }
}
