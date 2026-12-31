import type { Edge, Node } from "@xyflow/react";
import * as Y from "yjs";
import { DATA_KEY, RANK_KEY } from "./canvasDocLayout";
import { isSyncedField } from "./isSyncedField";
import type { ElementKind } from "./types";
import { withField } from "./withField";
import { withoutField } from "./withoutField";

export type RestoredFields<T> = {
  element: T;
  /** Synced top-level fields the copy has and the document lacks (fill-in). */
  fill: Map<string, unknown>;
  /** Synced data keys the copy has and the document lacks (fill-in). */
  fillData: Map<string, unknown>;
};

/**
 * `base` with every field the document holds for the element: an existing key
 * keeps its place, a new one is appended (Yjs editor model spec §2, "The last
 * local copy, and restoring an element", steps 2 and 3). A synced key the
 * copy has and the document lacks stays and is listed for the fill-in when
 * `fillIn`, this device's own undo or redo; otherwise the document is the
 * truth and the key leaves.
 */
export function readRestoredFields<T extends Node | Edge>(
  kind: ElementKind,
  base: T,
  copy: T | undefined,
  map: Y.Map<unknown>,
  isSyncedDataKey: (key: string) => boolean,
  fillIn: boolean
): RestoredFields<T> {
  let element = base;
  for (const [field, value] of map.entries()) {
    if (field !== RANK_KEY && field !== DATA_KEY) {
      element = withField(element, field, value);
    }
  }
  const fill = new Map<string, unknown>();
  for (const [field, value] of Object.entries(copy ?? {})) {
    if (value === undefined || !isSyncedField(kind, field) || map.has(field)) {
      continue;
    }
    if (fillIn) {
      fill.set(field, value);
    } else {
      element = withoutField(element, field);
    }
  }
  const fillData = new Map<string, unknown>();
  const docData = map.get(DATA_KEY);
  if (!(docData instanceof Y.Map) && element.data === undefined) {
    return { element, fill, fillData };
  }
  const data: Record<string, unknown> = { ...(element.data ?? {}) };
  if (docData instanceof Y.Map) {
    for (const [key, value] of docData.entries()) {
      data[key] = value;
    }
  }
  for (const [key, value] of Object.entries(copy?.data ?? {})) {
    const inDoc = docData instanceof Y.Map && docData.has(key);
    if (value === undefined || inDoc || !isSyncedDataKey(key)) {
      continue;
    }
    if (fillIn) {
      fillData.set(key, value);
    } else {
      Reflect.deleteProperty(data, key);
    }
  }
  return { element: withField(element, DATA_KEY, data), fill, fillData };
}
