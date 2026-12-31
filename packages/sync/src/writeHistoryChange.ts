import * as Y from "yjs";
import {
  HISTORY_FIELDS,
  HISTORY_PLAIN_FIELDS,
  HISTORY_VERSIONS,
} from "./constants";
import { isSameJson } from "./isSameJson";
import type { SyncHistoryRecord } from "./types";
import { versionMapOf } from "./versionMapOf";

/** Sets each field of a version that the change changed, inside its map. */
export function writeVersionChange(
  map: Y.Map<unknown>,
  before: Readonly<Record<string, unknown>>,
  after: Readonly<Record<string, unknown>>
): void {
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (isSameJson(before[key], after[key])) {
      continue;
    }
    const value = after[key];
    if (value === undefined) {
      map.delete(key);
    } else {
      map.set(key, value);
    }
  }
}

/**
 * Writes the difference a change made, in one transaction: a map for each
 * added version, a delete for each removed one, each changed field inside a
 * changed version's map, each changed plain field. `before` is the record
 * as read (`readHistoryDoc`), never the raw document, so a device never
 * writes the numbering rule's renumbering itself: the server does. A field
 * written inside a version map another device deleted is dropped when the two
 * merge, so this never brings a deleted version back.
 */
export function writeHistoryChange(
  doc: Y.Doc,
  before: SyncHistoryRecord,
  after: SyncHistoryRecord
): void {
  doc.transact(() => {
    const fields = doc.getMap<unknown>(HISTORY_FIELDS);
    for (const key of HISTORY_PLAIN_FIELDS) {
      if (!isSameJson(before[key], after[key])) {
        fields.set(key, after[key]);
      }
    }
    const versions = doc.getMap<unknown>(HISTORY_VERSIONS);
    const prior = new Map(
      before.versions.map((version) => [version.id, version])
    );
    const kept = new Set(after.versions.map((version) => version.id));
    for (const version of before.versions) {
      if (!kept.has(version.id)) {
        versions.delete(version.id);
      }
    }
    for (const version of after.versions) {
      const was = prior.get(version.id);
      const map = versions.get(version.id);
      if (was === undefined) {
        versions.set(version.id, versionMapOf(version));
      } else if (map instanceof Y.Map) {
        writeVersionChange(map, was, version);
      }
    }
  });
}
