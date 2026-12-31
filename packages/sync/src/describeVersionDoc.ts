import * as Y from "yjs";
import { CANVAS_NODES } from "./constants";
import { docMediaReferences } from "./docMediaReferences";
import { isCopyDeletedByDevice } from "./isCopyDeletedByDevice";
import { loadDoc } from "./loadDoc";
import type { DocKind, VersionDocFacts } from "./types";

/** What a saved document's two states say; a side that is null gives null facts. */
export function describeVersionDoc(
  kind: DocKind,
  before: Uint8Array | null,
  copy: Uint8Array | null
): VersionDocFacts {
  const beforeVector =
    before === null ? null : Y.encodeStateVectorFromUpdate(before);
  const copyVector = copy === null ? null : Y.encodeStateVectorFromUpdate(copy);
  const references = new Set<string>();
  const cardsOf = (state: Uint8Array | null): number | null => {
    if (state === null) {
      return null;
    }
    const doc = loadDoc(kind, [state]);
    for (const reference of docMediaReferences(doc)) {
      references.add(reference);
    }
    return kind === "canvas" ? doc.getMap(CANVAS_NODES).size : null;
  };
  const beforeCards = cardsOf(before);
  const copyCards = cardsOf(copy);
  return {
    beforeVector,
    copyVector,
    beforeCards,
    copyCards,
    copyDeleted:
      kind === "canvas" && copy !== null
        ? isCopyDeletedByDevice(copy, beforeVector)
        : null,
    references: [...references].sort(),
  };
}
