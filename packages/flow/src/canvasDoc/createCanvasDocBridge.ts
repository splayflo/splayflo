import { REMOTE_ORIGIN } from "@splayflo/sync";
import type { Edge, Node } from "@xyflow/react";
import * as Y from "yjs";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import type { StepChange, StepOrigin } from "@/canvasHistory/types";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import {
  DATA_KEY,
  EDGES_MAP,
  GEOMETRY_FIELDS,
  LOCAL_ORIGIN,
  NODES_MAP,
  RANK_KEY,
  SEED_ORIGIN,
} from "./canvasDocLayout";
import { createPromptStrings } from "./createPromptStrings";
import { dataFieldKey } from "./dataFieldKey";
import { fieldOf } from "./fieldOf";
import { fillElementMap } from "./fillElementMap";
import { geometryEqual } from "./geometryEqual";
import { isSyncedDataKey } from "./isSyncedDataKey";
import { isSyncedField } from "./isSyncedField";
import { planCatchUp } from "./planCatchUp";
import { planRankWrites } from "./planRankWrites";
import { planSocketReorderRanks } from "./planSocketReorderRanks";
import { readCanvasSnapshot } from "./readCanvasSnapshot";
import { rebuildRestoredEdge } from "./rebuildRestoredEdge";
import { rebuildRestoredNode } from "./rebuildRestoredNode";
import { retireCanvasNodes } from "./retireCanvasNodes";
import { sortByRank } from "./sortByRank";
import type {
  CanvasDocBridge,
  CanvasDocBridgeDeps,
  ElementKind,
  FlowLists,
  RemotePresence,
} from "./types";
import { withField } from "./withField";
import { withFieldsFrom } from "./withFieldsFrom";
import { withoutField } from "./withoutField";

const GEOMETRY: ReadonlySet<string> = new Set(GEOMETRY_FIELDS);

type PendingPatch = { fields: Set<string>; ran: boolean };

/** An element's last store object, and the map whose deletion an undo or redo would reverse. */
type LastLocal<T> = { element: T; deleted: Y.ID | null };

/** The writes one open step takes in a pass: one transaction, the step its origin. */
type SteppedWrites = {
  writes: (() => void)[];
  deletes: (() => void)[];
  changes: StepChange[];
};

/** A type `Transaction.changed` names: an element map or its data map. */
type ChangedType =
  Y.Transaction["changed"] extends Map<infer Key, unknown> ? Key : never;

type Pass = {
  /** Geometry of elements about to be deleted, in a transaction of its own. */
  beforeDelete: (() => void)[];
  /** Writes an open step takes (spec §2, "Transactions"). */
  stepped: Map<StepOrigin, SteppedWrites>;
  writes: (() => void)[];
  deletes: (() => void)[];
  /** Nodes whose `parentId` changed in this pass. */
  parentChanged: Set<string>;
  /** Nodes this pass adds to the document: their prompts are registered once written. */
  addedNodes: Node[];
};

/** Hands a write to the open step that takes it, or to the pass's local writes. */
function route(
  pass: Pass,
  step: StepOrigin | null,
  change: StepChange,
  write: () => void,
  as: "writes" | "deletes"
): void {
  if (step === null) {
    pass[as].push(write);
    return;
  }
  const entry = pass.stepped.get(step) ?? {
    writes: [],
    deletes: [],
    changes: [],
  };
  entry[as].push(write);
  entry.changes.push(change);
  pass.stepped.set(step, entry);
}

/**
 * Keeps the canvas document in step with React Flow's store (Yjs editor
 * model spec §2). Store to document: a synced field is written only when it
 * changed between the two store states, no bridge patch is queued for it,
 * and it differs from the document (spike rule 3, both halves). Geometry
 * waits for quiet, except in a pass that changes a `parentId`. A write an
 * open step's scope covers goes in that step's transaction, with the step as
 * origin; every other write has the local origin. A reader's bridge (sync
 * spec §9, row 25) writes nothing: no store pass, no quiet geometry, no
 * repair; it only applies the document to the store.
 */
export function createCanvasDocBridge(
  deps: CanvasDocBridgeDeps
): CanvasDocBridge {
  const { doc, classifier, motion, steps } = deps;
  const writesDocument = (deps.mode ?? "owner") === "owner";
  const maps = {
    node: doc.getMap<Y.Map<unknown>>(NODES_MAP),
    edge: doc.getMap<Y.Map<unknown>>(EDGES_MAP),
  };
  const lastLocal = {
    node: new Map<string, LastLocal<Node>>(),
    edge: new Map<string, LastLocal<Edge>>(),
  };
  const pendingPatches = {
    node: new Map<string, PendingPatch>(),
    edge: new Map<string, PendingPatch>(),
  };
  const pendingReorder = {
    node: { queued: false, ran: false },
    edge: { queued: false, ran: false },
  };
  /**
   * The elements the bridge's own patches add (true) or remove (false) while
   * their updaters wait in React Flow's queue (sync spec §9, "Changes still in
   * React Flow's queue"). An entry leaves when its patch's updater runs, in
   * either mode. React Flow runs every queued updater in one drain, so an
   * earlier updater that clears a later patch's entry for the same element
   * changes nothing: the later updater runs in the same drain.
   */
  const queuedPresence = {
    node: new Map<string, boolean>(),
    edge: new Map<string, boolean>(),
  };
  /**
   * The map each element the store holds was read from (sync spec §9, "A
   * replaced element"): recorded when the bridge reads or writes it, and
   * dropped when the element leaves the store. A transaction that sets a
   * held element's id to a different map replaces the element.
   */
  const readFrom = {
    node: new Map<string, Y.Map<unknown>>(),
    edge: new Map<string, Y.Map<unknown>>(),
  };
  /**
   * Elements the bridge took out of the store while the document keeps them
   * (a held wire replaced by one with a missing endpoint, row 30): the store
   * pass that sees one leave writes no deletion.
   */
  const leftOut = { node: new Set<string>(), edge: new Set<string>() };
  /** Nodes whose store geometry differs from the document's. */
  const pendingGeometry = new Set<string>();
  const prompts = createPromptStrings({
    setNodes: deps.setNodes,
    onForeignWrite: deps.onForeignPromptWrite ?? (() => undefined),
  });
  let detached = false;
  /** True while the bridge runs its own transactions: none of them is copied back. */
  let writing = false;

  const keepLastLocal = (element: Node | Edge, deleted: Y.ID | null): void => {
    if ("position" in element) {
      lastLocal.node.set(element.id, { element, deleted });
    } else {
      lastLocal.edge.set(element.id, { element, deleted });
    }
  };

  const fragmentOf = (id: string, key: string): Y.XmlFragment | null => {
    const data = maps.node.get(id)?.get(DATA_KEY);
    const value = data instanceof Y.Map ? data.get(key) : undefined;
    return value instanceof Y.XmlFragment ? value : null;
  };

  /** Records the fragments the document holds for `node`, built from its store strings. */
  const registerPrompts = (node: Node): void => {
    for (const key of classifier.fragmentKeysOf(node)) {
      const fragment = fragmentOf(node.id, key);
      if (fragment !== null) {
        prompts.built(node.id, key, fragment, node.data?.[key]);
      }
    }
  };

  /** The store's elements were read from the document's maps as they are now. */
  const recordReadFrom = (
    kind: ElementKind,
    list: readonly (Node | Edge)[]
  ): void => {
    for (const element of list) {
      const map = maps[kind].get(element.id);
      if (map !== undefined) {
        readFrom[kind].set(element.id, map);
      }
    }
  };

  const initial = deps.store.getState();
  recordReadFrom("node", initial.nodes);
  recordReadFrom("edge", initial.edges);
  for (const node of initial.nodes) {
    registerPrompts(node);
  }

  /** A restored node's prompt values: each fragment the document holds becomes its string (spec §5). */
  const restorePrompts = (
    id: string,
    element: Node,
    copy: Node | undefined
  ): Node => {
    const keys = classifier.fragmentKeysOf(element);
    if (keys.length === 0) {
      return element;
    }
    const data: Record<string, unknown> = { ...element.data };
    for (const key of keys) {
      const fragment = data[key];
      if (!(fragment instanceof Y.XmlFragment)) {
        continue;
      }
      const value = prompts.restored(id, key, fragment, copy?.data?.[key]);
      if (value === undefined) {
        Reflect.deleteProperty(data, key);
      } else {
        data[key] = value;
      }
    }
    return withField(element, DATA_KEY, data);
  };

  const rankOf = (kind: ElementKind, id: string): string | undefined => {
    const rank = maps[kind].get(id)?.get(RANK_KEY);
    return typeof rank === "string" ? rank : undefined;
  };

  const geometryDiffers = (map: Y.Map<unknown>, element: Node): boolean =>
    GEOMETRY_FIELDS.some(
      (field) => !geometryEqual(fieldOf(element, field), map.get(field))
    );

  const writeGeometry = (map: Y.Map<unknown>, element: Node): void => {
    for (const field of GEOMETRY_FIELDS) {
      const value = fieldOf(element, field);
      if (value === undefined) {
        if (map.has(field)) {
          map.delete(field);
        }
      } else if (!geometryEqual(value, map.get(field))) {
        map.set(field, value);
      }
    }
  };

  /**
   * The ids the store holds once React Flow's queue has run the bridge's
   * patches: the store's own, with each queued addition counted as held and
   * each queued removal as gone.
   */
  const heldIds = (
    kind: ElementKind,
    list: readonly (Node | Edge)[]
  ): Set<string> => {
    const held = new Set(list.map((element) => element.id));
    for (const [id, isHeld] of queuedPresence[kind]) {
      if (isHeld) {
        held.add(id);
      } else {
        held.delete(id);
      }
    }
    return held;
  };

  /**
   * The copy a restore reads: for an element whose queued removal has not run,
   * the store's element, which that removal keeps as its last local copy.
   */
  const copyOf =
    <T extends Node | Edge>(
      kind: ElementKind,
      list: readonly T[],
      copies: ReadonlyMap<string, LastLocal<T>>
    ) =>
    (id: string): T | undefined =>
      (queuedPresence[kind].get(id) === false
        ? list.find((element) => element.id === id)
        : undefined) ?? copies.get(id)?.element;

  /** Patches whose updater ran are forgotten: their fields are treated as usual from now. */
  const forgetRanPatches = (): void => {
    for (const kind of ["node", "edge"] as const) {
      for (const [id, entry] of pendingPatches[kind]) {
        if (entry.ran) {
          pendingPatches[kind].delete(id);
        }
      }
      if (pendingReorder[kind].ran) {
        pendingReorder[kind] = { queued: false, ran: false };
      }
    }
  };

  /** The element map names a parent the document lacks. */
  const danglingParent = (map: Y.Map<unknown>): boolean => {
    const parent = map.get("parentId");
    return typeof parent === "string" && !maps.node.has(parent);
  };

  const passFields = (
    kind: ElementKind,
    before: Node | Edge,
    after: Node | Edge,
    map: Y.Map<unknown>,
    pass: Pass
  ): void => {
    const skip = pendingPatches[kind].get(after.id)?.fields;
    for (const field of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      if (!isSyncedField(kind, field) || skip?.has(field)) {
        continue;
      }
      if (kind === "node" && GEOMETRY.has(field)) {
        continue;
      }
      const previous = fieldOf(before, field);
      const next = fieldOf(after, field);
      if (deepValueEqual(previous, next)) {
        continue;
      }
      if (field === "parentId" && next === undefined && danglingParent(map)) {
        // The bridge dropped a parent the document lacks from the store
        // element only (sync spec §9, row 30): a received element, a
        // catch-up at attach. Removing it from the document is the server's.
        continue;
      }
      if (field === "parentId") {
        pass.parentChanged.add(after.id);
      }
      if (deepValueEqual(next, map.get(field))) {
        continue;
      }
      pass.writes.push(() => {
        if (next === undefined) {
          map.delete(field);
        } else {
          map.set(field, next);
        }
      });
    }
    if (
      before.data === after.data ||
      after.data === undefined ||
      skip?.has(DATA_KEY)
    ) {
      return;
    }
    const afterData = after.data;
    const node = kind === "node" && "position" in after ? after : null;
    const fragmentKeys = node === null ? [] : classifier.fragmentKeysOf(node);
    const existing = map.get(DATA_KEY);
    const data = existing instanceof Y.Map ? existing : null;
    // Read when the write runs: the first write into a missing data map
    // creates it, in whichever transaction runs first.
    const dataMap = (): Y.Map<unknown> => {
      const current = map.get(DATA_KEY);
      if (current instanceof Y.Map) {
        return current;
      }
      const created = new Y.Map<unknown>();
      map.set(DATA_KEY, created);
      return created;
    };
    for (const key of new Set([
      ...Object.keys(before.data ?? {}),
      ...Object.keys(afterData),
    ])) {
      if (fragmentKeys.includes(key)) {
        // A prompt never goes from the store into its fragment (spec §5).
        if (!deepValueEqual(before.data?.[key], afterData[key])) {
          prompts.storeWrote(after.id, key, afterData[key]);
        }
        continue;
      }
      if (
        !isSyncedDataKey(kind, node, key, classifier) ||
        skip?.has(dataFieldKey(key))
      ) {
        continue;
      }
      const previous = before.data?.[key];
      const next = afterData[key];
      const from = data?.get(key);
      if (deepValueEqual(previous, next) || deepValueEqual(next, from)) {
        continue;
      }
      const field = dataFieldKey(key);
      const change: StepChange =
        "position" in after
          ? {
              type: "field",
              kind: "node",
              element: after,
              field,
              from,
              to: next,
            }
          : {
              type: "field",
              kind: "edge",
              element: after,
              field,
              from,
              to: next,
            };
      route(
        pass,
        steps.stepFor(change),
        change,
        () => {
          if (next === undefined) {
            dataMap().delete(key);
          } else {
            dataMap().set(key, next);
          }
        },
        "writes"
      );
    }
  };

  const passList = (
    kind: ElementKind,
    before: readonly (Node | Edge)[],
    after: readonly (Node | Edge)[],
    pass: Pass
  ): void => {
    if (before === after) {
      return;
    }
    const beforeById = new Map(before.map((element) => [element.id, element]));
    const afterById = new Map(after.map((element) => [element.id, element]));
    before.forEach((element, index) => {
      if (afterById.has(element.id)) {
        return;
      }
      pendingPatches[kind].delete(element.id);
      readFrom[kind].delete(element.id);
      const map = maps[kind].get(element.id);
      const leftOutByBridge = leftOut[kind].delete(element.id);
      // A map the document already dropped (an undo, a redo) had its copy
      // kept by the document-to-store patch, with the map it deleted; one the
      // bridge left out of the store stays in the document.
      if (map === undefined || leftOutByBridge) {
        return;
      }
      keepLastLocal(element, map._item?.id ?? null);
      if (
        "position" in element &&
        pendingGeometry.has(element.id) &&
        !motion.isInMotion(
          before.filter((item) => "position" in item),
          element.id
        )
      ) {
        pass.beforeDelete.push(() => writeGeometry(map, element));
      }
      pendingGeometry.delete(element.id);
      const change: StepChange =
        "position" in element
          ? { type: "removed", kind: "node", element, index }
          : { type: "removed", kind: "edge", element, index };
      route(
        pass,
        steps.stepFor(change),
        change,
        () => maps[kind].delete(element.id),
        "deletes"
      );
    });
    const added: (Node | Edge)[] = [];
    for (const element of after) {
      const previous = beforeById.get(element.id);
      // An element whose object did not change is never read: a drag
      // rewrites one node per frame on a canvas of hundreds.
      if (previous === element) {
        continue;
      }
      const map = maps[kind].get(element.id);
      if (previous === undefined) {
        if (map === undefined) {
          added.push(element);
          if ("position" in element) {
            pass.addedNodes.push(element);
          }
          if (kind === "node" && fieldOf(element, "parentId") !== undefined) {
            pass.parentChanged.add(element.id);
          }
        }
        continue;
      }
      if (map === undefined) {
        continue;
      }
      passFields(kind, previous, element, map, pass);
      if ("position" in element && geometryDiffers(map, element)) {
        pendingGeometry.add(element.id);
      }
    }
    const survivorsBefore = before
      .filter((element) => afterById.has(element.id))
      .map((element) => element.id);
    const survivorsAfter = after
      .filter((element) => beforeById.has(element.id))
      .map((element) => element.id);
    const reordered =
      !pendingReorder[kind].queued &&
      survivorsBefore.some((id, index) => id !== survivorsAfter[index]);
    if (added.length === 0 && !reordered) {
      return;
    }
    // A store order that already agrees with the read order (the bridge
    // itself just applied it from the document) writes no rank. Without this
    // check the socket rule below re-permutes ranks the bridge has just read,
    // and two devices diverge (found while writing this plan).
    if (
      added.length === 0 &&
      sortByRank(after, (id) => rankOf(kind, id)).every(
        (element, index) => element.id === after[index]?.id
      )
    ) {
      return;
    }
    const socketRanks =
      kind === "edge" && reordered && added.length === 0
        ? planSocketReorderRanks(
            before.filter(
              (element): element is Edge => !("position" in element)
            ),
            after.filter(
              (element): element is Edge => !("position" in element)
            ),
            (id) => rankOf("edge", id)
          )
        : null;
    const ranks =
      socketRanks ??
      planRankWrites(
        after.map((element) => element.id),
        (id) => rankOf(kind, id),
        reordered
      );
    // An added element goes in whole, its rank with it, in one write.
    for (const element of added) {
      const rank = ranks.get(element.id) ?? null;
      ranks.delete(element.id);
      const index = after.indexOf(element);
      const change: StepChange =
        "position" in element
          ? { type: "added", kind: "node", element, index }
          : { type: "added", kind: "edge", element, index };
      route(
        pass,
        steps.stepFor(change),
        change,
        () => {
          const map = new Y.Map<unknown>();
          maps[kind].set(element.id, map);
          readFrom[kind].set(element.id, map);
          fillElementMap(map, kind, element, rank, classifier);
        },
        "writes"
      );
    }
    if (ranks.size === 0) {
      return;
    }
    const writeRanks = () => {
      for (const [id, rank] of ranks) {
        maps[kind].get(id)?.set(RANK_KEY, rank);
      }
    };
    // Node order is never a step's; an edge reorder is the fan-in numbering.
    const change: StepChange = {
      type: "order",
      from: survivorsBefore,
      to: survivorsAfter,
    };
    route(
      pass,
      kind === "edge" ? steps.stepFor(change) : null,
      change,
      writeRanks,
      "writes"
    );
  };

  let cancelFrame: (() => void) | null = null;
  let lastSignature: string | null = null;

  const geometrySignature = (nodes: readonly Node[]): string =>
    JSON.stringify(
      nodes.map((item) => [item.id, item.position, item.width, item.height])
    );

  /**
   * Quiet (spec §2, "Geometry and quiet"): nothing in motion, and one frame
   * passed with no change to any node's geometry. Then every pending node's
   * geometry is written once.
   */
  const onFrame = (): void => {
    cancelFrame = null;
    if (detached) {
      return;
    }
    const { nodes } = deps.store.getState();
    const signature = geometrySignature(nodes);
    const quiet = !motion.isInMotion(nodes) && signature === lastSignature;
    lastSignature = signature;
    if (!quiet) {
      cancelFrame = deps.requestFrame(onFrame);
      return;
    }
    lastSignature = null;
    const byId = new Map(nodes.map((item) => [item.id, item]));
    let wrote = false;
    doc.transact(() => {
      for (const id of pendingGeometry) {
        const map = maps.node.get(id);
        const current = byId.get(id);
        if (
          map !== undefined &&
          current !== undefined &&
          geometryDiffers(map, current)
        ) {
          writeGeometry(map, current);
          wrote = true;
        }
      }
    }, LOCAL_ORIGIN);
    pendingGeometry.clear();
    // A save made while this geometry waited stored the document's older
    // value, and no store change follows this write to schedule another.
    if (wrote) {
      deps.onQuietWrite?.();
    }
  };

  const scheduleQuiet = (): void => {
    if (detached || pendingGeometry.size === 0 || cancelFrame !== null) {
      return;
    }
    cancelFrame = deps.requestFrame(onFrame);
  };

  /**
   * A pass that changes a `parentId` writes at once: every changed parent,
   * the geometry of those nodes, of every frame the pass refit and of all
   * that frame's members, from the store (spec §2, "`parentId` is written at
   * once").
   */
  const writeParentPass = (
    state: FlowLists,
    previous: FlowLists,
    pass: Pass
  ): void => {
    if (pass.parentChanged.size === 0) {
      return;
    }
    const before = new Map(previous.nodes.map((item) => [item.id, item]));
    const now = new Set(pass.parentChanged);
    for (const frame of state.nodes) {
      const old = before.get(frame.id);
      const isFrame = state.nodes.some(
        (member) => member.parentId === frame.id
      );
      const refit =
        old !== undefined &&
        GEOMETRY_FIELDS.some(
          (field) => !geometryEqual(fieldOf(old, field), fieldOf(frame, field))
        );
      if (!(isFrame && refit)) {
        continue;
      }
      now.add(frame.id);
      for (const member of state.nodes) {
        if (member.parentId === frame.id) {
          now.add(member.id);
        }
      }
    }
    const byId = new Map(state.nodes.map((item) => [item.id, item]));
    pass.writes.push(() => {
      for (const id of now) {
        const map = maps.node.get(id);
        const current = byId.get(id);
        if (map !== undefined && current !== undefined) {
          writeGeometry(map, current);
        }
        pendingGeometry.delete(id);
      }
    });
  };

  const runAll = (writes: readonly (() => void)[]): void => {
    for (const write of writes) {
      write();
    }
  };

  /**
   * The pass's transactions, in order (spec §2, "Transactions"): the geometry
   * of elements about to be deleted, then each open step's writes in the
   * order the steps opened, then every other write. One transaction has one
   * origin, and the undo manager sorts by origin.
   */
  const commitPass = (pass: Pass): void => {
    writing = true;
    try {
      if (pass.beforeDelete.length > 0) {
        doc.transact(() => runAll(pass.beforeDelete), LOCAL_ORIGIN);
      }
      const stepped = [...pass.stepped].sort(([a], [b]) => a.seq - b.seq);
      for (const [step, entry] of stepped) {
        steps.write(
          step,
          () => {
            runAll(entry.writes);
            runAll(entry.deletes);
          },
          entry.changes
        );
      }
      if (pass.writes.length > 0 || pass.deletes.length > 0) {
        doc.transact(() => {
          runAll(pass.writes);
          runAll(pass.deletes);
        }, LOCAL_ORIGIN);
      }
    } finally {
      writing = false;
    }
  };

  const onStoreChange = (state: FlowLists, previous: FlowLists): void => {
    // A reader's store changes (a frame refit, a card fit, a system write)
    // never reach the document: the pass below is the only path that queues
    // geometry for a quiet write, so a reader makes none of those either.
    if (detached || !writesDocument) {
      return;
    }
    if (state.nodes === previous.nodes && state.edges === previous.edges) {
      steps.afterPass();
      return;
    }
    forgetRanPatches();
    const pass: Pass = {
      beforeDelete: [],
      stepped: new Map(),
      writes: [],
      deletes: [],
      parentChanged: new Set(),
      addedNodes: [],
    };
    passList("node", previous.nodes, state.nodes, pass);
    passList("edge", previous.edges, state.edges, pass);
    writeParentPass(state, previous, pass);
    commitPass(pass);
    for (const node of pass.addedNodes) {
      registerPrompts(node);
    }
    steps.afterPass();
    scheduleQuiet();
  };

  const settle = <T extends { nodes: Node[] }>(snapshot: T): T => {
    if (detached) {
      return snapshot;
    }
    let changed = false;
    const nodes = snapshot.nodes.map((item) => {
      const map = maps.node.get(item.id);
      let settled: Node = item;
      if (map !== undefined && geometryDiffers(map, item)) {
        for (const field of GEOMETRY_FIELDS) {
          settled = map.has(field)
            ? withField(settled, field, map.get(field))
            : withoutField(settled, field);
        }
      }
      // Typing whose updater is still queued is saved too, even when the
      // queue is dropped, as at unmount (spec Decisions, row 12).
      settled = prompts.settleNode(settled);
      changed ||= settled !== item;
      return settled;
    });
    return changed ? { ...snapshot, nodes } : snapshot;
  };

  /** The id of the element map `type` belongs to (the map itself or its data map), or null. */
  const elementIdOf = (kind: ElementKind, type: ChangedType): string | null => {
    const top = maps[kind];
    const parent = type.parent;
    const element = Object.is(parent, top)
      ? type
      : Object.is(parent?.parent, top)
        ? parent
        : null;
    const key = element?._item?.parentSub;
    return typeof key === "string" ? key : null;
  };

  const patchElement = <T extends Node | Edge>(
    kind: ElementKind,
    element: T,
    map: Y.Map<unknown>,
    fields: ReadonlySet<string>
  ): T => {
    let patched = element;
    for (const field of fields) {
      if (field === DATA_KEY) {
        // The whole data map was replaced: take its entries as a plain
        // object (never the Yjs map itself), and keep this device's own keys.
        const data = map.get(DATA_KEY);
        const current: Node | Edge = patched;
        const node = kind === "node" && "position" in current ? current : null;
        const kept = Object.entries(patched.data ?? {}).filter(
          ([key]) => !isSyncedDataKey(kind, node, key, classifier)
        );
        const previousData = patched.data ?? {};
        // A prompt's fragment never enters the store: it keeps its string.
        const synced = data instanceof Y.Map ? [...data.entries()] : [];
        patched = withField(patched, DATA_KEY, {
          ...Object.fromEntries(
            synced.map(([key, value]) => [
              key,
              value instanceof Y.AbstractType ? previousData[key] : value,
            ])
          ),
          ...Object.fromEntries(kept),
        });
      } else if (field.startsWith(`${DATA_KEY}.`)) {
        const key = field.slice(DATA_KEY.length + 1);
        const data = map.get(DATA_KEY);
        const nextData: Record<string, unknown> = { ...(patched.data ?? {}) };
        if (data instanceof Y.Map && data.get(key) instanceof Y.AbstractType) {
          // A prompt's fragment never enters the store: it keeps its string.
        } else if (data instanceof Y.Map && data.has(key)) {
          nextData[key] = data.get(key);
        } else {
          Reflect.deleteProperty(nextData, key);
        }
        patched = withField(patched, DATA_KEY, nextData);
      } else if (field === "parentId" && danglingParent(map)) {
        // A parent the document lacks stays out of the store (sync spec §9,
        // row 30); the store pass never writes its removal back.
        patched = withoutField(patched, field);
      } else if (map.has(field)) {
        patched = withField(patched, field, map.get(field));
      } else {
        patched = withoutField(patched, field);
      }
    }
    return patched;
  };

  type DocPatch<T> = {
    /** Node ids the patch writes (`restoredIds` during an undo). */
    ids: string[];
    reorder: boolean;
    presence: RemotePresence;
    apply: (list: T[]) => T[];
  };

  /** What the document changed in one list, as a store patch takes it. */
  type DocChanges<T> = {
    /** Per held element, its changed fields (`position`, …, `data`, `data.<key>`). */
    changed: ReadonlyMap<string, ReadonlySet<string>>;
    /** Held elements the document lost, with the map whose deletion an undo would reverse. */
    removed: ReadonlyMap<string, Y.ID | null>;
    added: ReadonlyMap<string, T>;
    replaced: ReadonlyMap<string, T>;
    /** Removed from the store only: the document keeps them. */
    leftOutHere: ReadonlySet<string>;
    reorder: boolean;
    /** A changed element as the patch leaves it, when its updater runs. */
    patch: (element: T, fields: ReadonlySet<string>) => T;
  };

  /**
   * The store patch for `changes`, with the bridge's bookkeeping: its fields
   * skipped by the store pass while it waits (`pendingPatches`), its order
   * (`pendingReorder`), and each element it adds or removes counted as held
   * or gone until its updater runs (`queuedPresence`). Null when it changes
   * nothing.
   */
  const docPatch = <T extends Node | Edge>(
    kind: ElementKind,
    changes: DocChanges<T>
  ): DocPatch<T> | null => {
    const { changed, removed, added, replaced, leftOutHere, reorder } = changes;
    if (changed.size === 0 && removed.size === 0 && !reorder) {
      return null;
    }
    for (const [id, fields] of changed) {
      const entry = pendingPatches[kind].get(id) ?? {
        fields: new Set<string>(),
        ran: false,
      };
      for (const field of fields) {
        entry.fields.add(field);
      }
      entry.ran = false;
      pendingPatches[kind].set(id, entry);
    }
    if (reorder) {
      pendingReorder[kind] = { queued: true, ran: false };
    }
    for (const id of removed.keys()) {
      queuedPresence[kind].set(id, false);
    }
    for (const id of added.keys()) {
      queuedPresence[kind].set(id, true);
    }
    return {
      ids: [
        ...changed.keys(),
        ...removed.keys(),
        ...added.keys(),
        ...replaced.keys(),
      ],
      reorder,
      presence: {
        added: [...added.values()].flatMap((element) =>
          element.hidden ? [] : [element.id]
        ),
        removed: [...removed.keys()],
      },
      apply: (list) => {
        for (const id of changed.keys()) {
          const entry = pendingPatches[kind].get(id);
          if (entry !== undefined) {
            entry.ran = true;
          }
        }
        if (reorder) {
          pendingReorder[kind].ran = true;
        }
        for (const id of [...removed.keys(), ...added.keys()]) {
          queuedPresence[kind].delete(id);
        }
        const next = list
          .filter((element) => {
            if (!removed.has(element.id)) {
              return true;
            }
            if (leftOutHere.has(element.id)) {
              leftOut[kind].add(element.id);
            } else {
              keepLastLocal(element, removed.get(element.id) ?? null);
            }
            return false;
          })
          .map((element) => {
            const replacement = replaced.get(element.id);
            if (replacement !== undefined) {
              return replacement;
            }
            const fields = changed.get(element.id);
            return fields === undefined
              ? element
              : changes.patch(element, fields);
          });
        const present = new Set(next.map((element) => element.id));
        for (const [id, element] of added) {
          if (!present.has(id)) {
            next.push(element);
          }
        }
        return reorder ? sortByRank(next, (id) => rankOf(kind, id)) : next;
      },
    };
  };

  /**
   * Marks the `parentId` of every held member whose parent the transaction
   * added, removed or replaced, though the member's own map is unchanged
   * (sync spec §9, "Received geometry and parents"): another device deleted
   * the frame of a member it never saw framed, or put such a frame back. The
   * patch reads the field again, so a parent the document lacks leaves the
   * store element and one it holds again comes back.
   */
  const markMembersOf = (
    parents: ReadonlySet<string>,
    held: ReadonlySet<string>,
    removed: ReadonlyMap<string, unknown>,
    changed: Map<string, Set<string>>
  ): void => {
    if (parents.size === 0) {
      return;
    }
    for (const id of held) {
      const parent = maps.node.get(id)?.get("parentId");
      if (
        removed.has(id) ||
        typeof parent !== "string" ||
        !parents.has(parent)
      ) {
        continue;
      }
      const fields = changed.get(id) ?? new Set<string>();
      fields.add("parentId");
      changed.set(id, fields);
    }
  };

  /**
   * What one transaction that is not the bridge's own changed in one list,
   * as a store patch (spec §2, "Document to store"). `held` is what the store
   * holds once the queue drains (`heldIds`). An element the document gained
   * and the store lacks is rebuilt by `restore`; `null` keeps it out. A held
   * element whose id the transaction set to a different map is rebuilt with
   * no last local copy and replaces the store element (sync spec §9, "A
   * replaced element"); `null` takes it out of the store and leaves it in the
   * document.
   */
  const readDocChanges = <T extends Node | Edge>(
    kind: ElementKind,
    transaction: Y.Transaction,
    held: ReadonlySet<string>,
    copyFor: (id: string) => T | undefined,
    restore: (id: string, map: Y.Map<unknown>, copy: T | undefined) => T | null
  ): DocPatch<T> | null => {
    const top = maps[kind];
    const changed = new Map<string, Set<string>>();
    const removed = new Map<string, Y.ID | null>();
    const added = new Map<string, T>();
    const replaced = new Map<string, T>();
    /** Removed from the store only: the document keeps them. */
    const leftOutHere = new Set<string>();
    let rankChanged = false;
    for (const [type, keys] of transaction.changed) {
      if (Object.is(type, top)) {
        for (const key of keys) {
          if (key === null) {
            continue;
          }
          const map = top.get(key);
          if (map === undefined) {
            if (held.has(key)) {
              removed.set(key, top._map.get(key)?.id ?? null);
              readFrom[kind].delete(key);
            }
          } else if (!held.has(key)) {
            const element = restore(key, map, copyFor(key));
            if (element !== null) {
              added.set(key, element);
              readFrom[kind].set(key, map);
            }
          } else if (!Object.is(readFrom[kind].get(key), map)) {
            // A held element's prompts were its old map's fragments.
            if (kind === "node") {
              prompts.prune((nodeId) => nodeId !== key);
            }
            const element = restore(key, map, undefined);
            if (element === null) {
              removed.set(key, null);
              leftOutHere.add(key);
              readFrom[kind].delete(key);
            } else {
              replaced.set(key, element);
              readFrom[kind].set(key, map);
            }
          }
        }
        continue;
      }
      const id = elementIdOf(kind, type);
      if (id === null || !held.has(id)) {
        continue;
      }
      const isDataMap = !Object.is(type.parent, top);
      const fields = changed.get(id) ?? new Set<string>();
      for (const key of keys) {
        if (key === null) {
          continue;
        }
        if (!isDataMap && key === RANK_KEY) {
          rankChanged = true;
        } else {
          fields.add(isDataMap ? dataFieldKey(key) : key);
        }
      }
      if (fields.size > 0) {
        changed.set(id, fields);
      }
    }
    if (kind === "node") {
      markMembersOf(
        new Set([...removed.keys(), ...added.keys(), ...replaced.keys()]),
        held,
        removed,
        changed
      );
    }
    return docPatch(kind, {
      changed,
      removed,
      added,
      replaced,
      leftOutHere,
      // A new map brings its own rank: an added or replaced element takes
      // its place in the read order.
      reorder: rankChanged || added.size > 0 || replaced.size > 0,
      patch: (element, fields) => {
        const map = top.get(element.id);
        return map === undefined
          ? element
          : patchElement(kind, element, map, fields);
      },
    });
  };

  /** Queues the patches into React Flow's store, nodes before edges. */
  const queuePatches = (
    nodePatch: DocPatch<Node> | null,
    edgePatch: DocPatch<Edge> | null
  ): void => {
    if (nodePatch !== null) {
      steps.patched(nodePatch.ids);
      deps.setNodes((nodes) => {
        const next = nodePatch.apply(nodes);
        return nodePatch.reorder ? orderParentsFirst(next) : next;
      });
    }
    if (edgePatch !== null) {
      deps.setEdges(edgePatch.apply);
    }
  };

  /** Writes the keys a restored element's copy has and the document lacks (spec §2, step 3). */
  const fillIn = (
    map: Y.Map<unknown>,
    fill: ReadonlyMap<string, unknown>,
    fillData: ReadonlyMap<string, unknown>,
    repairs: (() => void)[]
  ): void => {
    if (fill.size === 0 && fillData.size === 0) {
      return;
    }
    repairs.push(() => {
      for (const [field, value] of fill) {
        map.set(field, value);
      }
      if (fillData.size === 0) {
        return;
      }
      const existing = map.get(DATA_KEY);
      const data: Y.Map<unknown> =
        existing instanceof Y.Map ? existing : new Y.Map<unknown>();
      if (data !== existing) {
        map.set(DATA_KEY, data);
      }
      for (const [key, value] of fillData) {
        data.set(key, value);
      }
    });
  };

  const onDocTransaction = (transaction: Y.Transaction): void => {
    if (
      detached ||
      writing ||
      steps.isSilent() ||
      transaction.origin === LOCAL_ORIGIN ||
      transaction.origin === SEED_ORIGIN
    ) {
      return;
    }
    const state = deps.store.getState();
    const hasNode = (id: string) => maps.node.has(id);
    const isRetired = (map: Y.Map<unknown> | undefined) => {
      const data = map?.get(DATA_KEY);
      const kind = data instanceof Y.Map ? data.get("kind") : undefined;
      const type = map?.get("type");
      return (
        (typeof kind === "string" && deps.retiredNodeKinds?.has(kind)) ||
        (typeof type === "string" && deps.retiredNodeKinds?.has(type))
      );
    };
    // Only this device's own undo or redo writes back (D1), and never a
    // reader's bridge: it takes the document as it is, in the store too.
    const repairing = transaction.local && writesDocument;
    const repairs: (() => void)[] = [];
    const nodePatch = readDocChanges(
      "node",
      transaction,
      heldIds("node", state.nodes),
      copyOf("node", state.nodes, lastLocal.node),
      (id, map, copy) => {
        if (isRetired(map)) {
          return null;
        }
        const rebuilt = rebuildRestoredNode(
          id,
          map,
          copy,
          classifier,
          hasNode,
          repairing
        );
        // A prompt's fragment is restored with the node, never filled in.
        for (const key of classifier.fragmentKeysOf(rebuilt.element)) {
          rebuilt.fillData.delete(key);
        }
        if (repairing) {
          fillIn(map, rebuilt.fill, rebuilt.fillData, repairs);
          if (rebuilt.dropParent) {
            repairs.push(() => map.delete("parentId"));
          }
        }
        return restorePrompts(id, rebuilt.element, copy);
      }
    );
    const edgePatch = readDocChanges(
      "edge",
      transaction,
      heldIds("edge", state.edges),
      copyOf("edge", state.edges, lastLocal.edge),
      (id, map, copy) => {
        const source = map.get("source") ?? copy?.source;
        const target = map.get("target") ?? copy?.target;
        if (
          (typeof source === "string" && isRetired(maps.node.get(source))) ||
          (typeof target === "string" && isRetired(maps.node.get(target)))
        ) {
          return null;
        }
        const rebuilt = rebuildRestoredEdge(
          id,
          map,
          copy,
          classifier,
          hasNode,
          repairing
        );
        if (rebuilt.element === null) {
          // Cleaning a merge's dangling wire out of the document is 3.4's.
          if (repairing) {
            repairs.push(() => maps.edge.delete(id));
          }
          return null;
        }
        if (repairing) {
          fillIn(map, rebuilt.fill, rebuilt.fillData, repairs);
        }
        return rebuilt.element;
      }
    );
    if (repairs.length > 0) {
      // Started inside this transaction's cleanup: Yjs applies these writes
      // now, as a transaction of its own (local, outside undo); its observers
      // run after this one's cleanup (spec §2, "The last local copy, and
      // restoring an element", steps 3 and 4).
      doc.transact(() => runAll(repairs), LOCAL_ORIGIN);
    }
    if (transaction.origin === REMOTE_ORIGIN && deps.onRemotePresence) {
      if (nodePatch !== null) {
        deps.onRemotePresence("node", nodePatch.presence);
      }
      if (edgePatch !== null) {
        deps.onRemotePresence("edge", edgePatch.presence);
      }
    }
    queuePatches(nodePatch, edgePatch);
    // Typing, an undo or redo of it, and from 3.4 a remote edit: each changed
    // prompt derives its markdown and queues one updater (spec §5).
    prompts.afterTransaction(transaction);
  };

  /**
   * Catching up at attach (sync spec §9): a stored document took updates
   * between `load` and this attach, which the store, built from a `load`,
   * lacks. Every element the document holds and the store lacks, or the store
   * holds and the document lacks, the document's order of the elements both
   * hold, and every synced field whose document value differs from `loaded` and
   * from the store, is patched into the store as a remote change
   * (`planCatchUp`; presence and order are judged against the store, so a
   * `loaded` from another load than the store's keeps or misses no element):
   * through React Flow's queue, with a remote patch's bookkeeping, written
   * nowhere.
   * Values come from the document read as `load` reads it
   * (`readCanvasSnapshot`), so a dangling `parentId` or a wire with a missing
   * endpoint stays out of the store as at load, and a prompt takes the markdown
   * its fragment derives; a changed or added prompt is registered as built from
   * that string, the string the store then holds, as `load` would have answered
   * it. StrictMode's second attach starts from the pipeline's store again
   * (React Flow's `StoreUpdater` empties its store at cleanup and refills it
   * from `defaultNodes` at mount) and catches up itself.
   */
  const catchUp = (loaded: FlowLists): void => {
    const current = retireCanvasNodes(
      readCanvasSnapshot(doc, classifier),
      deps.retiredNodeKinds
    );
    const plan = planCatchUp(
      { loaded, current, store: deps.store.getState() },
      classifier
    );
    const addedNodes = new Set(plan.node.added);
    for (const node of current.nodes) {
      if (addedNodes.has(node.id)) {
        registerPrompts(node);
        continue;
      }
      const fields = plan.node.changed.get(node.id);
      for (const key of classifier.fragmentKeysOf(node)) {
        const fragment = fragmentOf(node.id, key);
        if (fragment !== null && fields?.has(dataFieldKey(key))) {
          prompts.built(node.id, key, fragment, node.data[key]);
        }
      }
    }
    const catchUpPatch = <T extends Node | Edge>(
      kind: ElementKind,
      list: readonly T[]
    ): DocPatch<T> | null => {
      const { removed, added, changed, reordered } = plan[kind];
      const now = new Map(list.map((element) => [element.id, element]));
      const leftOutHere = new Set<string>();
      for (const id of removed) {
        readFrom[kind].delete(id);
        // A wire whose endpoint the document lost stays in it (row 30).
        if (maps[kind].has(id)) {
          leftOutHere.add(id);
        }
      }
      const gained = new Map<string, T>();
      for (const id of added) {
        const element = now.get(id);
        const map = maps[kind].get(id);
        if (element !== undefined && map !== undefined) {
          gained.set(id, element);
          readFrom[kind].set(id, map);
        }
      }
      return docPatch(kind, {
        changed,
        // No undo or redo of this attach can bring back a map deleted before it.
        removed: new Map(removed.map((id) => [id, null])),
        added: gained,
        replaced: new Map(),
        leftOutHere,
        reorder: reordered || gained.size > 0,
        patch: (element, fields) => {
          const source = now.get(element.id);
          return source === undefined
            ? element
            : withFieldsFrom(element, source, fields);
        },
      });
    };
    queuePatches(
      catchUpPatch("node", current.nodes),
      catchUpPatch("edge", current.edges)
    );
  };

  if (deps.loaded !== undefined) {
    catchUp(deps.loaded);
  }

  doc.on("afterTransaction", onDocTransaction);

  return {
    onStoreChange,
    settle,
    hasPendingGeometry: () => pendingGeometry.size > 0,
    lastLocalNode: (id) => lastLocal.node.get(id)?.element,
    lastLocalEdge: (id) => lastLocal.edge.get(id)?.element,
    nodeOf: (id) =>
      deps.store.getState().nodes.find((node) => node.id === id) ??
      lastLocal.node.get(id)?.element,
    edgeOf: (id) =>
      deps.store.getState().edges.find((edge) => edge.id === id) ??
      lastLocal.edge.get(id)?.element,
    pruneLastLocal: (keep) => {
      for (const copies of [lastLocal.node, lastLocal.edge]) {
        for (const [id, entry] of copies) {
          if (entry.deleted === null || !keep(entry.deleted)) {
            copies.delete(id);
          }
        }
      }
      prompts.prune(
        (nodeId) => maps.node.has(nodeId) || lastLocal.node.has(nodeId)
      );
    },
    detach: () => {
      detached = true;
      prompts.detach();
      doc.off("afterTransaction", onDocTransaction);
      cancelFrame?.();
      cancelFrame = null;
    },
  };
}
