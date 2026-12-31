import type * as Y from "yjs";
import {
  HISTORY_FIELDS,
  HISTORY_PLAIN_FIELDS,
  HISTORY_VERSIONS,
} from "./constants";
import type { SyncHistoryRecord } from "./types";
import { versionMapOf } from "./versionMapOf";

/**
 * Writes a whole record into an empty history document, in one transaction:
 * each plain field into `history`, a map per version into `versions`. It
 * writes no `numberConfirmed`: only the server confirms a number.
 */
export function writeHistoryDoc(doc: Y.Doc, record: SyncHistoryRecord): void {
  doc.transact(() => {
    const fields = doc.getMap<unknown>(HISTORY_FIELDS);
    for (const key of HISTORY_PLAIN_FIELDS) {
      fields.set(key, record[key]);
    }
    const versions = doc.getMap<unknown>(HISTORY_VERSIONS);
    for (const version of record.versions) {
      versions.set(version.id, versionMapOf(version));
    }
  });
}
