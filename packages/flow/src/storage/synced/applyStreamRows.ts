import { REMOTE_ORIGIN } from "@splayflo/sync";
import * as Y from "yjs";
import { parseRowKey } from "./parseRowKey";
import type { DeviceRow, StreamRowsDeps } from "./types";

/**
 * What the client's `committed` does with a batch's `r:` rows (sync spec §8,
 * "Stream events", `update`): once the row has committed, it is applied to
 * the document's live copy, if one is open, under `REMOTE_ORIGIN`. Stream
 * rows are never relayed: every tab receives the stream and writes the row
 * itself (add-if-absent, so the batch lists it even when another tab stored
 * it first). Rows of other kinds are left alone; a row Yjs refuses is logged
 * and the rest still land.
 */
export function applyStreamRows(
  rows: readonly DeviceRow[],
  { live }: StreamRowsDeps
): void {
  for (const { docId, rowKey, bytes } of rows) {
    if (parseRowKey(rowKey)?.kind !== "r") {
      continue;
    }
    const doc = live.get(docId);
    if (doc === null) {
      continue;
    }
    try {
      Y.applyUpdate(doc, bytes, REMOTE_ORIGIN);
    } catch (error) {
      console.warn(
        `flow: the stream row ${rowKey} of ${docId} could not be applied to the live copy`,
        error
      );
    }
  }
}
