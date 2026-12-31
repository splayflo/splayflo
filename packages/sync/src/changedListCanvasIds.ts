import * as Y from "yjs";
import type { ChangedKeys } from "./writerTypes";

/** Includes both replacement of an entry and edits to its nested fields. */
export function changedListCanvasIds(
  canvases: Y.Map<unknown>,
  changed: ChangedKeys
): string[] {
  const found = new Set<string>();
  for (const [type, keys] of changed) {
    if (type === canvases) {
      for (const key of keys) {
        if (key !== null) {
          found.add(key);
        }
      }
    } else if (type instanceof Y.AbstractType) {
      for (let item = type._item; item !== null; ) {
        const { parent } = item;
        if (parent === canvases && item.parentSub !== null) {
          found.add(item.parentSub);
          break;
        }
        item = parent instanceof Y.AbstractType ? parent._item : null;
      }
    }
  }
  return [...found];
}
