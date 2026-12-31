import { markdownToPromptFragment } from "@splayflo/uikit/canvas-domain";
import type { Edge, Node } from "@xyflow/react";
import * as Y from "yjs";
import { DATA_KEY, RANK_KEY } from "./canvasDocLayout";
import { isSyncedDataKey } from "./isSyncedDataKey";
import { isSyncedField } from "./isSyncedField";
import type { ElementKind, FieldClassifier } from "./types";

/**
 * Writes an element's synced fields into `map`, already set into its parent
 * map, inside the caller's transaction. `undefined` values are left out. An
 * element with `data` gets a data map even when every key in it is
 * per-device (spec §1). `rank` null leaves the rank to the caller. Each of a
 * node's fragment keys gets a `Y.XmlFragment` built from its string, after it
 * is set into the data map (spec §5); an absent or non-string value gives one
 * empty paragraph.
 */
export function fillElementMap(
  map: Y.Map<unknown>,
  kind: ElementKind,
  element: Node | Edge,
  rank: string | null,
  classifier: FieldClassifier,
  write?: (fragment: Y.XmlFragment, markdown: string) => void
): void {
  for (const [field, value] of Object.entries(element)) {
    if (value !== undefined && isSyncedField(kind, field)) {
      map.set(field, value);
    }
  }
  if (rank !== null) {
    map.set(RANK_KEY, rank);
  }
  const node = kind === "node" && "position" in element ? element : null;
  const fragmentKeys = node === null ? [] : classifier.fragmentKeysOf(node);
  if (element.data === undefined && fragmentKeys.length === 0) {
    return;
  }
  const data = new Y.Map<unknown>();
  map.set(DATA_KEY, data);
  for (const [key, value] of Object.entries(element.data ?? {})) {
    if (
      value !== undefined &&
      !fragmentKeys.includes(key) &&
      isSyncedDataKey(kind, node, key, classifier)
    ) {
      data.set(key, value);
    }
  }
  for (const key of fragmentKeys) {
    const fragment = new Y.XmlFragment();
    data.set(key, fragment);
    const value = element.data?.[key];
    if (write) {
      write(fragment, typeof value === "string" ? value : "");
      continue;
    }
    try {
      markdownToPromptFragment(
        typeof value === "string" ? value : "",
        fragment
      );
    } catch (error) {
      console.error(`Canvas document: could not build ${key}`, error);
    }
  }
}
