import * as Y from "yjs";

/**
 * The update `change` makes to `doc`, a scratch copy of a document (sync spec
 * §7, "Adopting a canvas", step 1: every update is computed on scratch
 * documents): the copy's state vector before, then `change` in one
 * transaction of it, then only what that added, encoded. Applied to the
 * document the copy was loaded from, the update makes the same change, and
 * it carries nothing the copy held before. The copy keeps the change; the
 * caller destroys it. Nothing here writes a row or touches a live copy.
 */
export function scratchUpdate(
  doc: Y.Doc,
  change: (doc: Y.Doc) => void
): Uint8Array {
  const before = Y.encodeStateVector(doc);
  doc.transact(() => change(doc));
  return Y.encodeStateAsUpdate(doc, before);
}
