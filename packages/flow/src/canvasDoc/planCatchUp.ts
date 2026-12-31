import type { Edge, Node } from "@xyflow/react";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import { GEOMETRY_FIELDS } from "./canvasDocLayout";
import { dataFieldKey } from "./dataFieldKey";
import { fieldOf } from "./fieldOf";
import { geometryEqual } from "./geometryEqual";
import { isSyncedDataKey } from "./isSyncedDataKey";
import { isSyncedField } from "./isSyncedField";
import type { ElementKind, FieldClassifier, FlowLists } from "./types";

/** What one list of the store takes at attach. */
export type CatchUpPlan = {
  /** Ids of elements the store holds and the document lacks. */
  removed: string[];
  /** Ids of elements the document holds and the store lacks. */
  added: string[];
  /** Per element the store and the document hold, the fields it takes from the document (`position`, …, `data.<key>`). */
  changed: Map<string, Set<string>>;
  /** The document holds the elements the store holds in another order. */
  reordered: boolean;
};

const GEOMETRY: ReadonlySet<string> = new Set(GEOMETRY_FIELDS);

const dataOf = (element: Node | Edge | undefined): Record<string, unknown> =>
  element?.data ?? {};

/** The fields of `held` that take `now`'s value: synced, changed since `then`, and not already the store's. */
function changedFields(
  kind: ElementKind,
  now: Node | Edge,
  then: Node | Edge | undefined,
  held: Node | Edge,
  classifier: FieldClassifier
): Set<string> {
  const fields = new Set<string>();
  const differs = (field: string, a: unknown, b: unknown): boolean =>
    kind === "node" && GEOMETRY.has(field)
      ? !geometryEqual(a, b)
      : !deepValueEqual(a, b);
  const take = (
    field: string,
    value: unknown,
    before: unknown,
    store: unknown
  ) => {
    if (differs(field, value, before) && differs(field, value, store)) {
      fields.add(field);
    }
  };
  for (const field of new Set([
    ...Object.keys(now),
    ...Object.keys(then ?? {}),
    ...Object.keys(held),
  ])) {
    if (isSyncedField(kind, field)) {
      take(
        field,
        fieldOf(now, field),
        then === undefined ? undefined : fieldOf(then, field),
        fieldOf(held, field)
      );
    }
  }
  const node = kind === "node" && "position" in now ? now : null;
  for (const key of new Set([
    ...Object.keys(dataOf(now)),
    ...Object.keys(dataOf(then)),
    ...Object.keys(dataOf(held)),
  ])) {
    if (isSyncedDataKey(kind, node, key, classifier)) {
      take(
        dataFieldKey(key),
        dataOf(now)[key],
        dataOf(then)[key],
        dataOf(held)[key]
      );
    }
  }
  return fields;
}

function planList(
  kind: ElementKind,
  loaded: readonly (Node | Edge)[],
  current: readonly (Node | Edge)[],
  store: readonly (Node | Edge)[],
  classifier: FieldClassifier
): CatchUpPlan {
  const then = new Map(loaded.map((element) => [element.id, element]));
  const now = new Map(current.map((element) => [element.id, element]));
  const held = new Map(store.map((element) => [element.id, element]));
  const removed = store
    .filter((element) => !now.has(element.id))
    .map((element) => element.id);
  const added: string[] = [];
  const changed = new Map<string, Set<string>>();
  for (const element of current) {
    const inStore = held.get(element.id);
    if (inStore === undefined) {
      added.push(element.id);
      continue;
    }
    const fields = changedFields(
      kind,
      element,
      then.get(element.id),
      inStore,
      classifier
    );
    if (fields.size > 0) {
      changed.set(element.id, fields);
    }
  }
  const keptBefore = store
    .map((element) => element.id)
    .filter((id) => now.has(id));
  const keptNow = current
    .map((element) => element.id)
    .filter((id) => held.has(id));
  return {
    removed,
    added,
    changed,
    reordered: keptBefore.some((id, index) => id !== keptNow[index]),
  };
}

/**
 * What the store takes at attach (sync spec §9, "Catching up at attach"):
 * the document as it reads now (`current`, read as `load` reads it) against
 * the store and the snapshot `load` built from it (`loaded`). Presence and
 * order are judged against the store, since the load pipeline never adds,
 * removes or reorders an element of a synced document: an element the store
 * holds and the document lacks is removed, one the document holds and the
 * store lacks is added, and the store takes the document's order when the
 * elements both hold are in another. A `loaded` from another load than the
 * store's then neither keeps an element the document lost nor misses one it
 * gained. For an element both hold, each synced field (a prompt by its
 * derived string, which the snapshots carry) whose document value differs
 * from `loaded` and from the store is changed, so a field the load pipeline
 * changed and the document did not keeps the pipeline's value. Per-device fields and local keys are never
 * planned; `data` is never a field itself, each synced key is.
 */
export function planCatchUp(
  lists: { loaded: FlowLists; current: FlowLists; store: FlowLists },
  classifier: FieldClassifier
): Record<ElementKind, CatchUpPlan> {
  const { loaded, current, store } = lists;
  return {
    node: planList(
      "node",
      loaded.nodes,
      current.nodes,
      store.nodes,
      classifier
    ),
    edge: planList(
      "edge",
      loaded.edges,
      current.edges,
      store.edges,
      classifier
    ),
  };
}
