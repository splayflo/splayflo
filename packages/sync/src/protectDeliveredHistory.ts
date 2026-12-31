import * as Y from "yjs";
import { HISTORY_VERSIONS, NUMBER_CONFIRMED_KEY } from "./constants";
import { writeVersionChange } from "./writeHistoryChange";
import type { ChangedKeys } from "./writerTypes";

/** Capture the visible authoritatively delivered maps before Yjs can discard
 * them in a same-key conflict. Explicit deletion of a visible version is
 * allowed. A later copy cannot repopulate an already deleted paid result. */
export function protectDeliveredHistory(
  doc: Y.Doc,
  delivered: ReadonlyMap<string, number>
) {
  const versions = doc.getMap(HISTORY_VERSIONS);
  const prior = new Map<
    string,
    { version: Y.Map<unknown>; fields: Record<string, unknown> }
  >();
  for (const [id, version] of versions) {
    const number = delivered.get(id);
    if (number !== undefined && version instanceof Y.Map) {
      const fields: Record<string, unknown> = {
        ...version.toJSON(),
        number,
        [NUMBER_CONFIRMED_KEY]: true,
      };
      prior.set(id, { version, fields });
    }
  }
  return (
    changed: ChangedKeys,
    changedParents: ReadonlyMap<unknown, readonly unknown[]>
  ) => {
    for (const id of changed.get(versions) ?? []) {
      if (id === null || !delivered.has(id) || !versions.has(id)) {
        continue;
      }
      const original = prior.get(id);
      if (original === undefined) {
        versions.delete(id);
      } else if (versions.get(id) !== original.version) {
        versions.set(id, new Y.Map(Object.entries(original.fields)));
      }
    }
    for (const [id, { version, fields }] of prior) {
      if (changedParents.has(version) && versions.get(id) === version) {
        writeVersionChange(version, version.toJSON(), fields);
      }
    }
  };
}
