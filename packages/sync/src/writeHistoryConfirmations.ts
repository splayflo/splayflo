import * as Y from "yjs";
import {
  HISTORY_FIELDS,
  HISTORY_VERSIONS,
  NUMBER_CONFIRMED_KEY,
} from "./constants";
import { isSameJson } from "./isSameJson";
import { readHistoryDoc } from "./readHistoryDoc";
import type { HistoryDocKind, SyncHistoryRecord } from "./types";
import type { WriterContext } from "./writerTypes";

/** The record as read, or null for a document that is not a history yet. */
function readOrNull(
  doc: Y.Doc,
  kind: HistoryDocKind
): SyncHistoryRecord | null {
  try {
    return readHistoryDoc(doc, kind);
  } catch {
    return null;
  }
}

/**
 * The server's writer for a history, after a device update to it was stored
 * (spec §4, row 11): it writes the record as read into the document, only the
 * values that differ: inside each kept version's map its `number`, its
 * renamed `media`, and `numberConfirmed`; a delete for each version past the
 * kind's cap (`HISTORY_VERSION_CAPS`: 50 for `llm` and `text`, none for
 * `chat`); the counter and the selection only when they differ, so it never
 * writes over a selection the person made. Every version's number is
 * confirmed as soon as it reaches the server, and a confirmed number never
 * changes.
 */
export function writeHistoryConfirmations(
  context: WriterContext,
  docId: string,
  kind: HistoryDocKind,
  doc: Y.Doc
): void {
  const record = readOrNull(doc, kind);
  if (record === null) {
    return;
  }
  const fields = doc.getMap<unknown>(HISTORY_FIELDS);
  const versions = doc.getMap<unknown>(HISTORY_VERSIONS);
  const writes: (() => void)[] = [];
  const kept = new Set(record.versions.map((version) => version.id));
  for (const version of record.versions) {
    const map = versions.get(version.id);
    if (!(map instanceof Y.Map)) {
      continue;
    }
    if (map.get("number") !== version.number) {
      writes.push(() => map.set("number", version.number));
    }
    if (kind === "llm" && !isSameJson(map.get("media"), version.media)) {
      writes.push(() => map.set("media", version.media));
    }
    if (map.get(NUMBER_CONFIRMED_KEY) !== true) {
      writes.push(() => map.set(NUMBER_CONFIRMED_KEY, true));
    }
  }
  for (const versionId of versions.keys()) {
    if (!kept.has(versionId)) {
      writes.push(() => versions.delete(versionId));
    }
  }
  for (const key of [
    "nextVersionNumber",
    "selectedVersionId",
  ] satisfies (keyof SyncHistoryRecord)[]) {
    if (fields.get(key) !== record[key]) {
      writes.push(() => fields.set(key, record[key]));
    }
  }
  if (writes.length > 0) {
    context.serverWrite(docId, doc, () => {
      for (const write of writes) {
        write();
      }
    });
  }
}
