import * as Y from "yjs";
import { DOC_ROOT_MAPS } from "./constants";
import type { DocKind } from "./types";

/**
 * A fresh document (gc on, the Yjs default) with its kind's root maps named,
 * then each update applied in order. Naming comes first: a document loaded
 * from bytes lists no type in `toJSON()` until it is named (spike §7), so a
 * reference scan of an unnamed document would find nothing.
 */
export function loadDoc(kind: DocKind, updates: readonly Uint8Array[]): Y.Doc {
  const doc = new Y.Doc();
  for (const name of DOC_ROOT_MAPS[kind]) {
    doc.getMap(name);
  }
  for (const update of updates) {
    Y.applyUpdate(doc, update);
  }
  return doc;
}
