import {
  CANVAS_META,
  CANVAS_RESTORED_AT_KEY,
  readNodeIncarnation,
} from "@splayflo/sync";
import {
  defaultDeleteFilter,
  defaultProtectedNodes,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import type { Edge, Node } from "@xyflow/react";
import { atom } from "nanostores";
import * as Y from "yjs";
import { DATA_KEY, EDGES_MAP, NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { areFieldWritesContinuous } from "./areFieldWritesContinuous";
import { buildCanvasPatch } from "./buildCanvasPatch";
import { changedPrompt } from "./changedPrompt";
import {
  classifyObjectChanges,
  type ObjectChanges,
  type ObjectLookup,
} from "./classifyObjectChanges";
import { PROMPT_PAUSE_MS, PROMPT_STEP_LABEL } from "./constants";
import { insertedMapKeys } from "./insertedMapKeys";
import { isEmptyCanvasPatch } from "./isEmptyCanvasPatch";
import { scopeAllowsField } from "./scopeAllowsField";
import { ALL_SCOPE } from "./scopePresets";
import { scopesOverlap } from "./scopesOverlap";
import type {
  CanvasHistory,
  CanvasSteps,
  ObjectHistory,
  ObjectsOf,
  RecordOptions,
  StepChange,
  StepLabel,
  StepOrigin,
  StepScope,
  StructuralHistoryStep,
  UndoableKeysOf,
} from "./types";
import { UNDOABLE_EDGE_DATA_KEYS } from "./undoableEdgeDataKeys";
import { unionScopes } from "./unionScopes";
import { writesLostToItem } from "./writesLostToItem";

export type YjsCanvasHistoryDeps = {
  getNodes: () => Node[];
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  undoableKeysOf: UndoableKeysOf;
  /** `flushSync` in the app; run then drain in tests. */
  flush: (run: () => void) => void;
  /**
   * Runs `run` once React has painted the restore. `isRestoring()` stays true
   * until then, so a consequence rule (the gravity spring) can stand aside.
   */
  scheduleRestoreRelease: (run: () => void) => void;
  hasVideoLedger?: (node: Node) => boolean;
  guardStructuralStep?: (step: StructuralHistoryStep) => Promise<void>;
  notify?: (message: string) => void;
  /** Milliseconds, for the pause that splits a prompt's typing into steps. */
  now: () => number;
  /** Each node's objects with an undo history of their own (spec §4); none when not given. */
  objectsOf?: ObjectsOf;
  /**
   * Another device's restore reached the attached document and the history
   * started over (versions spec §7); `restoredAt` is the value the document
   * holds, when it is a number.
   */
  onRestored?: (restoredAt: number) => void;
};

/** What the history needs from the bridge it is attached with. */
export type HistoryBridge = {
  /** Drops every last local copy whose deleted map `keep` says no item can bring back. */
  pruneLastLocal: (keep: (deleted: Y.ID) => boolean) => void;
  /** A node as the store holds it, else this device's last copy of it. */
  nodeOf: (id: string) => Node | undefined;
  /** An edge as the store holds it, else this device's last copy of it. */
  edgeOf: (id: string) => Edge | undefined;
};

export type YjsCanvasHistory = Omit<CanvasHistory, "undo" | "redo"> & {
  undo: () => void | Promise<void>;
  redo: () => void | Promise<void>;
  steps: CanvasSteps;
  /** One object's view of the stack (spec §4); inert while the history is disabled. */
  objectHistory: (objectKey: string) => ObjectHistory;
  /** The manager's stacks, bottom first; empty while detached. For tests. */
  stacks: () => { undo: readonly StackItem[]; redo: readonly StackItem[] };
  attach: (doc: Y.Doc, bridge: HistoryBridge) => void;
  detach: () => void;
};

type StackItem = Y.UndoManager["undoStack"][number];

type Step = StepOrigin & {
  label: StepLabel;
  scope: StepScope;
  coalesceKey: string | undefined;
  flushFalse: boolean;
  /** Every write the step made, for its label. */
  changes: StepChange[];
  /** The writes of the transaction now running, for the stack handlers. */
  pending: readonly StepChange[];
  /** The item this step created; a step that merged into an older one has none. */
  item: StackItem | null;
  /** The item the step's last transaction landed on. */
  lastItem: StackItem | null;
  /** `flush: false` markers still in React Flow's queue. */
  markers: number;
  /** The last marker ran: the step closes at the end of the pass that follows. */
  markerRan: boolean;
  ended: boolean;
};

type Bound = {
  doc: Y.Doc;
  um: Y.UndoManager;
  nodes: Y.Map<unknown>;
  edges: Y.Map<unknown>;
  bridge: HistoryBridge;
  /** Removes the history's own document listeners. */
  stopListening: () => void;
};

const LABEL = "label";
/** The ids of the cards undoing the item would remove. */
const REMOVES = "removes";
const LEDGER_MESSAGE =
  "Stop or dismiss unresolved image or video jobs before deleting this node";
const EMPTY_IDS: ReadonlySet<string> = new Set();

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "then" in value &&
    typeof value.then === "function"
  );
}

/** Whether a transaction or popped item changed anything in the canvas maps. */
function touches(
  changedParentTypes: ReadonlyMap<unknown, unknown>,
  maps: { nodes: Y.Map<unknown>; edges: Y.Map<unknown> }
): boolean {
  return (
    changedParentTypes.has(maps.nodes) || changedParentTypes.has(maps.edges)
  );
}

function labelOf(item: StackItem | undefined): string | null {
  const label = item?.meta.get(LABEL);
  return typeof label === "string" ? label : null;
}

function removesOf(item: StackItem | undefined): string[] {
  const ids = item?.meta.get(REMOVES);
  return Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === "string")
    : [];
}

/**
 * Canvas undo on Yjs's `UndoManager` (Yjs editor model spec §3). A step's
 * writes reach the document through the bridge, one transaction per step with
 * the step as its origin; the manager tracks only those. Undo applies one item
 * at a time, and an item that changes nothing is dropped and the next one
 * tried in the same press.
 */
export function createYjsCanvasHistory(
  deps: YjsCanvasHistoryDeps
): YjsCanvasHistory {
  const labels = atom<{ undoLabel: string | null; redoLabel: string | null }>({
    undoLabel: null,
    redoLabel: null,
  });
  const stepOf = new WeakMap<object, Step>();
  const openSteps: Step[] = [];
  const queuedSteps = new Set<Step>();
  const activeSteps: Step[] = [];
  const itemChanges = new WeakMap<StackItem, StepChange[]>();
  const restoring = new Map<number, ReadonlySet<string>>();
  let bound: Bound | null = null;
  let guarding: Bound | null = null;
  let enabled = true;
  let depth = 0;
  let counter = 0;
  let breakPending = false;
  let lastKey: string | null = null;
  let applying: Set<string> | null = null;
  let inRestoreFlush = false;
  let swapping = false;
  let silent = false;
  /** When the last prompt transaction was captured, by `now()`. */
  let lastPromptAt: number | null = null;
  /** Each fragment's content as the last transaction that touched it left it. */
  const fragmentXml = new WeakMap<Y.XmlFragment, string>();
  /** A typing item's fragment, and its content before the item's first write. */
  const promptStarts = new WeakMap<
    StackItem,
    { fragment: Y.XmlFragment; xml: string | undefined }
  >();
  /** A typing item that came back to its start, neutralised once its transactions are done. */
  let neutraliseDue: StackItem | null = null;
  /** The objects each item touches, and the one it belongs to (spec §4). */
  const itemObjects = new WeakMap<StackItem, ObjectChanges>();
  const objectListeners = new Set<() => void>();
  const objectsOf: ObjectsOf = deps.objectsOf ?? (() => []);

  const tick = (): number => {
    counter += 1;
    return counter;
  };

  const stepOfOrigin = (origin: unknown): Step | undefined =>
    typeof origin === "object" && origin !== null
      ? stepOf.get(origin)
      : undefined;

  const publish = (): void => {
    if (swapping) {
      return;
    }
    labels.set({
      undoLabel: labelOf(bound?.um.undoStack.at(-1)),
      redoLabel: labelOf(bound?.um.redoStack.at(-1)),
    });
    for (const listener of objectListeners) {
      listener();
    }
  };

  const prune = (): void => {
    if (swapping || bound === null) {
      return;
    }
    const items = [...bound.um.undoStack, ...bound.um.redoStack];
    bound.bridge.pruneLastLocal((deleted) =>
      items.some((item) => Y.isDeleted(item.deletions, deleted))
    );
  };

  const afterStacksChanged = (): void => {
    publish();
    prune();
  };

  /** The next write starts a new item, whatever its key. */
  const resetCapturing = (): void => {
    bound?.um.stopCapturing();
    lastKey = null;
    lastPromptAt = null;
  };

  const closeStep = (step: Step): void => {
    if (step.ended) {
      return;
    }
    step.ended = true;
    const index = openSteps.indexOf(step);
    if (index !== -1) {
      openSteps.splice(index, 1);
    }
    queuedSteps.delete(step);
    bound?.um.trackedOrigins.delete(step);
    if (typeof step.label === "function" && step.item !== null) {
      step.item.meta.set(LABEL, step.label(buildCanvasPatch(step.changes)));
    }
    publish();
  };

  const dropOpenSteps = (): void => {
    for (const step of [...openSteps]) {
      step.ended = true;
      bound?.um.trackedOrigins.delete(step);
    }
    openSteps.length = 0;
    queuedSteps.clear();
  };

  /** Both stacks start over, as the history does when it is switched off and on. */
  const resetStacks = (): void => {
    dropOpenSteps();
    breakPending = false;
    restoring.clear();
    bound?.um.clear();
    resetCapturing();
    afterStacksChanged();
  };

  const openStep = (
    label: StepLabel,
    scope: StepScope,
    coalesceKey: string | undefined,
    flushFalse: boolean
  ): Step => {
    for (const open of [...openSteps]) {
      if (scopesOverlap(open.scope, scope)) {
        closeStep(open);
      }
    }
    restoring.clear();
    if (breakPending) {
      breakPending = false;
      resetCapturing();
    }
    const seq = tick();
    const step: Step = {
      key: coalesceKey ?? `step:${seq}`,
      seq,
      label,
      scope,
      coalesceKey,
      flushFalse,
      changes: [],
      pending: [],
      item: null,
      lastItem: null,
      markers: 0,
      markerRan: false,
      ended: false,
    };
    stepOf.set(step, step);
    openSteps.push(step);
    bound?.um.trackedOrigins.add(step);
    return step;
  };

  /**
   * A `flush: false` record's writes are only queued when `fn` returns. A
   * marker pushed behind them runs in the same drain; the pass that drain
   * makes carries the step's writes, and the step closes at its end. A step
   * already closed (an overlapping open, `setEnabled`, a detach) has left
   * `queuedSteps`, and its marker does nothing.
   */
  const endStepInQueue = (step: Step): void => {
    queuedSteps.add(step);
    step.markers += 1;
    step.markerRan = false;
    deps.setNodes((next) => {
      if (!queuedSteps.has(step)) {
        return next;
      }
      step.markers -= 1;
      if (step.markers === 0) {
        queuedSteps.delete(step);
        step.markerRan = true;
      }
      return next;
    });
  };

  /** Runs React Flow's queue now if a `flush: false` marker is still in it. */
  const drainQueuedSteps = (): void => {
    if (queuedSteps.size > 0) {
      deps.flush(() => deps.setNodes((nodes) => nodes));
    }
  };

  const runInStep = <TResult>(
    step: Step,
    fn: () => TResult,
    flushed: boolean
  ): TResult => {
    activeSteps.push(step);
    depth += 1;
    let box: { value: TResult } | undefined;
    const run = (): void => {
      box = { value: fn() };
    };
    try {
      if (flushed) {
        deps.flush(run);
      } else {
        run();
      }
    } finally {
      depth -= 1;
      activeSteps.pop();
    }
    if (box === undefined) {
      closeStep(step);
      throw new Error(
        "createYjsCanvasHistory: record's fn did not run synchronously"
      );
    }
    return box.value;
  };

  const record = <TResult>(
    label: StepLabel,
    fn: () => TResult,
    options?: RecordOptions
  ): TResult => {
    if (!enabled || bound === null || inRestoreFlush) {
      return fn();
    }
    if (depth > 0) {
      const joined = activeSteps.at(-1);
      if (joined !== undefined) {
        joined.scope = unionScopes(joined.scope, options?.scope ?? ALL_SCOPE);
      }
      return fn();
    }
    const flushFalse = options?.flush === false;
    if (flushFalse && options?.coalesceKey !== undefined) {
      const key = options.coalesceKey;
      const waiting = [...queuedSteps].find((step) => step.key === key);
      if (waiting !== undefined) {
        const result = runInStep(waiting, fn, false);
        endStepInQueue(waiting);
        return result;
      }
    }
    if (!flushFalse) {
      drainQueuedSteps();
    }
    const step = openStep(
      label,
      options?.scope ?? ALL_SCOPE,
      options?.coalesceKey,
      flushFalse
    );
    const result = runInStep(step, fn, !flushFalse);
    if (isThenable(result)) {
      result.then(
        () => closeStep(step),
        () => closeStep(step)
      );
    } else if (flushFalse) {
      endStepInQueue(step);
    } else {
      closeStep(step);
    }
    return result;
  };

  const covers = (scope: StepScope, change: StepChange): boolean => {
    if (change.type !== "field") {
      return change.type === "order" ? scope.order : scope.structure;
    }
    const key = change.field.slice("data.".length);
    if (change.kind === "edge") {
      return scope.structure && UNDOABLE_EDGE_DATA_KEYS.includes(key);
    }
    return (
      deps.undoableKeysOf(change.element).includes(key) &&
      scopeAllowsField(scope.data, change.element.id, key)
    );
  };

  /**
   * Before `item` is undone or redone: a key whose value is the item's own
   * write, which won a concurrent merge, gets back the value the write
   * replaced instead of being left empty. Yjs's own undo
   * writes it, as this device's change in the same transaction, once the
   * writes that lost the merge count as the item's (`writesLostToItem`).
   */
  const passLostWrites = (target: Bound, item: StackItem): void => {
    const lost = writesLostToItem(item, target.doc, [
      target.nodes,
      target.edges,
    ]);
    if (lost !== null) {
      item.insertions = Y.mergeDeleteSets([item.insertions, lost]);
    }
  };

  /**
   * Removes an item that came back to where it began without leaving its
   * deleted items held by nothing: undoes it alone, silently (the values are
   * already there), and throws away the redo item that made (spec §3).
   */
  const neutralise = (target: Bound): void => {
    const { um } = target;
    const top = um.undoStack.pop();
    if (top === undefined) {
      return;
    }
    const below = um.undoStack;
    const redoBefore = um.redoStack.length;
    passLostWrites(target, top);
    um.undoStack = [top];
    swapping = true;
    silent = true;
    try {
      um.undo();
    } finally {
      // Also after a throw: the undo may have pushed its redo item already.
      um.undoStack = [...below, ...um.undoStack];
      um.currStackItem = null;
      if (um.redoStack.length > redoBefore) {
        um.redoStack.pop();
      }
      swapping = false;
      silent = false;
      resetCapturing();
      afterStacksChanged();
    }
  };

  const steps: CanvasSteps = {
    stepFor: (change) => {
      if (bound === null) {
        return null;
      }
      return openSteps.find((step) => covers(step.scope, change)) ?? null;
    },
    write: (origin, run, changes) => {
      const step = stepOf.get(origin);
      const target = bound;
      if (step === undefined || step.ended || target === null) {
        return;
      }
      if (
        step.flushFalse &&
        Boolean(import.meta.env.DEV) &&
        changes.some(
          (change) => change.type === "order" || change.kind === "edge"
        )
      ) {
        console.error(
          "Canvas undo: a flush: false step wrote edges; React Flow drains edges after its marker, so the write is outside the step."
        );
      }
      step.pending = changes;
      step.changes.push(...changes);
      step.lastItem = null;
      try {
        target.doc.transact(run, step);
      } finally {
        step.pending = [];
      }
      const item = step.lastItem;
      const merged = item === null ? undefined : itemChanges.get(item);
      if (
        item !== null &&
        item === target.um.undoStack.at(-1) &&
        merged !== undefined &&
        merged.length > 0 &&
        isEmptyCanvasPatch(buildCanvasPatch(merged))
      ) {
        if (areFieldWritesContinuous(merged)) {
          neutralise(target);
        } else {
          // An outside write to one of its fields sits inside the item:
          // undoing it silently would put that value back in the document
          // and not in the store. It stays, and takes no more writes.
          resetCapturing();
        }
      }
    },
    afterPass: () => {
      for (const step of [...openSteps]) {
        if (step.markerRan) {
          closeStep(step);
        }
      }
    },
    patched: (nodeIds) => {
      if (applying === null) {
        return;
      }
      for (const id of nodeIds) {
        applying.add(id);
      }
    },
    isSilent: () => silent,
  };

  /** True if undoing (or redoing) `item` would remove a card that still has media jobs. */
  const removesLedgerCard = (target: Bound, item: StackItem): boolean => {
    if (deps.hasVideoLedger === undefined) {
      return false;
    }
    const ids = removesOf(item).filter((id) => target.nodes.has(id));
    return deps
      .getNodes()
      .some((node) => ids.includes(node.id) && deps.hasVideoLedger?.(node));
  };

  /**
   * Undoes (or redoes) one item alone, the top one unless `index` names
   * another: the manager is handed a stack of that one item, and every other
   * item goes back in its place after (spec §3, "undo() and redo()"; §4).
   * True when it changed the document.
   */
  const applyOne = (
    target: Bound,
    direction: "undo" | "redo",
    index?: number
  ): boolean => {
    const { um } = target;
    const key = direction === "undo" ? "undoStack" : "redoStack";
    const stack = um[key];
    const at = index ?? stack.length - 1;
    const top = stack[at];
    if (top === undefined) {
      return false;
    }
    const below = [...stack.slice(0, at), ...stack.slice(at + 1)];
    passLostWrites(target, top);
    let changed = false;
    const onPopped = (event: {
      changedParentTypes: ReadonlyMap<unknown, unknown>;
    }): void => {
      changed = touches(event.changedParentTypes, target);
    };
    const token = tick();
    restoring.set(token, EMPTY_IDS);
    const ids = new Set<string>();
    applying = ids;
    um[key] = [top];
    um.on("stack-item-popped", onPopped);
    swapping = true;
    inRestoreFlush = true;
    let finished = false;
    try {
      deps.flush(() => {
        if (direction === "undo") {
          um.undo();
        } else {
          um.redo();
        }
      });
      finished = true;
    } finally {
      um.off("stack-item-popped", onPopped);
      um[key] = [...below, ...um[key]];
      um.currStackItem = null;
      swapping = false;
      inRestoreFlush = false;
      applying = null;
      if (!finished) {
        // No release is scheduled for a flush that threw: close the window now.
        restoring.delete(token);
      }
    }
    if (!changed) {
      restoring.delete(token);
      return false;
    }
    restoring.set(token, ids);
    deps.scheduleRestoreRelease(() => {
      restoring.delete(token);
    });
    return true;
  };

  const step = (direction: "undo" | "redo"): void | Promise<void> => {
    if (!enabled || bound === null || guarding === bound) {
      return;
    }
    const target = bound;
    drainQueuedSteps();
    for (const open of [...openSteps]) {
      closeStep(open);
    }
    resetCapturing();
    const stack = () =>
      direction === "undo" ? target.um.undoStack : target.um.redoStack;
    try {
      for (let top = stack().at(-1); top !== undefined; top = stack().at(-1)) {
        if (removesLedgerCard(target, top)) {
          deps.notify?.(LEDGER_MESSAGE);
          return;
        }
        const guard = deps.guardStructuralStep;
        const ids =
          guard === undefined
            ? []
            : removesOf(top).filter((id) => target.nodes.has(id));
        if (guard !== undefined && ids.length > 0) {
          const targets: StructuralHistoryStep["targets"][number][] = [];
          for (const nodeId of ids) {
            const incarnation = readNodeIncarnation(target.nodes.get(nodeId));
            if (incarnation === null) {
              deps.notify?.(
                "Could not verify the cards this history step changes"
              );
              return;
            }
            targets.push({ nodeId, incarnation });
          }
          guarding = target;
          const item = top;
          return (async () => {
            let skipped = false;
            try {
              await guard({
                kind: direction,
                doc: target.doc,
                origin: target.um,
                targets,
                apply: () => {
                  if (
                    !enabled ||
                    bound !== target ||
                    stack().at(-1) !== item ||
                    targets.some(({ nodeId, incarnation }) => {
                      const current = readNodeIncarnation(
                        target.nodes.get(nodeId)
                      );
                      return (
                        current?.client !== incarnation.client ||
                        current.clock !== incarnation.clock
                      );
                    })
                  ) {
                    return false;
                  }
                  if (removesLedgerCard(target, item)) {
                    deps.notify?.(LEDGER_MESSAGE);
                    return false;
                  }
                  skipped = !applyOne(target, direction);
                  return !skipped;
                },
              });
            } catch (error) {
              if (bound === target) {
                deps.notify?.(
                  error instanceof Error
                    ? error.message
                    : "Could not save the history change"
                );
              }
            } finally {
              if (guarding === target) {
                guarding = null;
              }
              if (bound === target) {
                resetCapturing();
                afterStacksChanged();
              }
            }
            if (skipped && bound === target) {
              await step(direction);
            }
          })();
        }
        if (applyOne(target, direction)) {
          return;
        }
        // Dead: the manager already dropped it. Never merge into the one below.
        resetCapturing();
      }
    } finally {
      resetCapturing();
      afterStacksChanged();
    }
  };

  const touchesObject = (item: StackItem, objectKey: string): boolean => {
    const changes = itemObjects.get(item);
    if (changes === undefined) {
      return false;
    }
    return (
      changes.touched.has(objectKey) ||
      [...changes.nodes].some((nodeId) => objectKey.startsWith(`${nodeId}:`))
    );
  };

  /** The object an item belongs to: every change of it is that object's part. */
  const ownerOf = (item: StackItem): string | null => {
    const parts = itemObjects.get(item)?.parts;
    if (parts === undefined || parts.size !== 1) {
      return null;
    }
    const [only] = parts;
    return only ?? null;
  };

  /**
   * The object's most recent item on that stack (spec §4, "Undoing an
   * object's step"): the first one, from the top, that touches it, and only
   * when it is the object's own. A mixed item stops the walk.
   */
  const objectItem = (
    target: Bound,
    direction: "undo" | "redo",
    objectKey: string
  ): number | null => {
    const stack =
      direction === "undo" ? target.um.undoStack : target.um.redoStack;
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      const item = stack[index];
      if (item !== undefined && touchesObject(item, objectKey)) {
        return ownerOf(item) === objectKey ? index : null;
      }
    }
    return null;
  };

  const objectStep = (direction: "undo" | "redo", objectKey: string): void => {
    if (!enabled || bound === null) {
      return;
    }
    const target = bound;
    drainQueuedSteps();
    for (const open of [...openSteps]) {
      closeStep(open);
    }
    resetCapturing();
    try {
      for (;;) {
        const index = objectItem(target, direction, objectKey);
        if (index === null || applyOne(target, direction, index)) {
          return;
        }
        // Dead for good: whatever could revive it would touch the object
        // and stop the walk. The manager dropped it; try the next one.
        resetCapturing();
      }
    } finally {
      resetCapturing();
      afterStacksChanged();
    }
  };

  const objectHistory = (objectKey: string): ObjectHistory => ({
    undo: () => objectStep("undo", objectKey),
    redo: () => objectStep("redo", objectKey),
    canUndo: () =>
      enabled &&
      bound !== null &&
      objectItem(bound, "undo", objectKey) !== null,
    canRedo: () =>
      enabled &&
      bound !== null &&
      objectItem(bound, "redo", objectKey) !== null,
    subscribe: (listener) => {
      objectListeners.add(listener);
      return () => {
        objectListeners.delete(listener);
      };
    },
  });

  return {
    record,
    objectHistory,
    breakCoalescing: () => {
      breakPending = true;
    },
    setEnabled: (next) => {
      if (next === enabled) {
        return;
      }
      enabled = next;
      resetStacks();
    },
    undo: () => step("undo"),
    redo: () => step("redo"),
    isRestoring: () => restoring.size > 0,
    restoredIds: () => {
      const ids = new Set<string>();
      for (const set of restoring.values()) {
        for (const id of set) {
          ids.add(id);
        }
      }
      return ids;
    },
    $labels: labels,
    steps,
    stacks: () => ({
      undo: bound?.um.undoStack ?? [],
      redo: bound?.um.redoStack ?? [],
    }),
    attach: (doc, bridge) => {
      const nodes = doc.getMap<unknown>(NODES_MAP);
      const edges = doc.getMap<unknown>(EDGES_MAP);
      /** Prompt typing (spec §3, "Prompt typing"): a key per prompt, split by pauses and breaks. */
      const capturePrompt = (transaction: Y.Transaction): boolean => {
        if (transaction.meta.get("addToHistory") === false) {
          return false;
        }
        const prompt = changedPrompt(transaction.changedParentTypes, nodes);
        if (prompt === null) {
          // A caret move: nothing changed, and the burst's clock is not touched.
          return true;
        }
        const key = `prompt:${prompt.nodeId}:${prompt.key}`;
        const time = deps.now();
        if (
          key !== lastKey ||
          breakPending ||
          lastPromptAt === null ||
          time - lastPromptAt > PROMPT_PAUSE_MS
        ) {
          um.stopCapturing();
          breakPending = false;
          lastKey = key;
        }
        lastPromptAt = time;
        return true;
      };
      const um: Y.UndoManager = new Y.UndoManager([nodes, edges], {
        captureTimeout: Number.POSITIVE_INFINITY,
        trackedOrigins: new Set<unknown>([ySyncPluginKey]),
        // y-tiptap's own undo filter: a paragraph that existed before the
        // step, and text that is not empty, are never deleted by an undo.
        // The canvas's maps are neither, so every one of their deletes passes.
        deleteFilter: (item) =>
          defaultDeleteFilter(item, defaultProtectedNodes),
        captureTransaction: (transaction) => {
          if (transaction.origin === ySyncPluginKey) {
            return capturePrompt(transaction);
          }
          const origin = stepOfOrigin(transaction.origin);
          if (
            origin !== undefined &&
            touches(transaction.changedParentTypes, { nodes, edges }) &&
            origin.key !== lastKey
          ) {
            um.stopCapturing();
            lastKey = origin.key;
          }
          return true;
        },
      });
      const lookup: ObjectLookup = {
        objectsOfNode: (nodeId) => {
          const node = bridge.nodeOf(nodeId);
          return node === undefined ? [] : objectsOf(node);
        },
        edgeEnds: (edgeId) => {
          const map = edges.get(edgeId);
          const target = map instanceof Y.Map ? map.get("target") : undefined;
          if (map instanceof Y.Map && typeof target === "string") {
            const handle = map.get("targetHandle");
            return {
              target,
              targetHandle: typeof handle === "string" ? handle : null,
            };
          }
          // A wire the transaction removed no longer reads in the document.
          const edge = bridge.edgeOf(edgeId);
          return edge === undefined
            ? null
            : { target: edge.target, targetHandle: edge.targetHandle };
        },
      };
      const onItem = (
        added: boolean,
        event: {
          stackItem: StackItem;
          origin: unknown;
          changedParentTypes: Iterable<readonly [unknown, readonly unknown[]]>;
        }
      ): void => {
        const item = event.stackItem;
        const origin = stepOfOrigin(event.origin);
        const inserted = insertedMapKeys(event.changedParentTypes, nodes);
        const typing = event.origin === ySyncPluginKey;
        if (typing) {
          const prompt = changedPrompt(
            new Map(event.changedParentTypes),
            nodes
          );
          if (added && prompt !== null) {
            promptStarts.set(item, {
              fragment: prompt.fragment,
              xml: fragmentXml.get(prompt.fragment),
            });
          }
          const start = promptStarts.get(item);
          if (
            start !== undefined &&
            start.xml !== undefined &&
            start.fragment.toString() === start.xml
          ) {
            neutraliseDue = item;
          }
        }
        if (added) {
          if (typing) {
            item.meta.set(LABEL, PROMPT_STEP_LABEL);
            itemChanges.set(item, []);
          } else if (origin === undefined) {
            // Made by an undo or redo: it carries the label of the item it undid.
            const undone = um.currStackItem?.meta.get(LABEL);
            item.meta.set(LABEL, typeof undone === "string" ? undone : null);
            itemChanges.set(item, []);
          } else {
            item.meta.set(
              LABEL,
              typeof origin.label === "string"
                ? origin.label
                : origin.label(buildCanvasPatch(origin.changes))
            );
            origin.item = item;
            itemChanges.set(item, [...origin.pending]);
          }
          item.meta.set(REMOVES, inserted);
        } else {
          if (origin !== undefined) {
            itemChanges.get(item)?.push(...origin.pending);
          }
          item.meta.set(REMOVES, [
            ...new Set([...removesOf(item), ...inserted]),
          ]);
        }
        if (origin !== undefined) {
          origin.lastItem = item;
        }
        const changes = classifyObjectChanges(
          event.changedParentTypes,
          { nodes, edges },
          lookup
        );
        const merged = added ? undefined : itemObjects.get(item);
        if (merged === undefined) {
          itemObjects.set(item, changes);
        } else {
          // A step that merges in a change outside its object loses its
          // owner, and keeps every object it touched.
          for (const object of changes.touched) {
            merged.touched.add(object);
          }
          for (const nodeId of changes.nodes) {
            merged.nodes.add(nodeId);
          }
          for (const part of changes.parts) {
            merged.parts.add(part);
          }
        }
        afterStacksChanged();
      };
      um.on("stack-item-added", (event) => onItem(true, event));
      um.on("stack-item-updated", (event) => onItem(false, event));
      um.on("stack-item-popped", afterStacksChanged);
      um.on("stack-cleared", afterStacksChanged);
      const remember = (fragment: Y.XmlFragment): void => {
        fragmentXml.set(fragment, fragment.toString());
      };
      const rememberNode = (id: string): void => {
        const map = nodes.get(id);
        const data = map instanceof Y.Map ? map.get(DATA_KEY) : undefined;
        if (!(data instanceof Y.Map)) {
          return;
        }
        for (const value of data.values()) {
          if (value instanceof Y.XmlFragment) {
            remember(value);
          }
        }
      };
      for (const id of nodes.keys()) {
        rememberNode(id);
      }
      // Registered after the manager's own listener, so its stack handlers
      // still read each fragment as it was before the transaction.
      const onTransaction = (transaction: Y.Transaction): void => {
        for (const type of transaction.changedParentTypes.keys()) {
          if (type instanceof Y.XmlFragment) {
            remember(type);
          }
        }
        // A node added or put back: its fragments are new, and read now.
        for (const [type, ids] of transaction.changed) {
          if (!Object.is(type, nodes)) {
            continue;
          }
          for (const id of ids) {
            if (id !== null) {
              rememberNode(id);
            }
          }
        }
      };
      // Another device's restore (versions spec §7): a transaction that is not
      // local changed `restoredAt` in the canvas's meta map. The reset runs once
      // every transaction's cleanup is done, never from a map observer: an
      // observer runs before the bridge's `afterTransaction` listener, and the
      // reset would prune the last local copies that listener rebuilds a card
      // the restore brought back from.
      const meta = doc.getMap<unknown>(CANVAS_META);
      const isRestore = (transactions: readonly Y.Transaction[]): boolean =>
        transactions.some((transaction) => {
          if (transaction.local) {
            return false;
          }
          for (const [type, keys] of transaction.changed) {
            if (Object.is(type, meta) && keys.has(CANVAS_RESTORED_AT_KEY)) {
              return true;
            }
          }
          return false;
        });
      // A typing item back at its start is neutralised once every
      // transaction's cleanup is done, never inside a handler (spec §3).
      const onAllTransactions = (
        _doc: Y.Doc,
        transactions: Y.Transaction[]
      ): void => {
        const due = neutraliseDue;
        neutraliseDue = null;
        if (isRestore(transactions)) {
          resetStacks();
          const restoredAt = meta.get(CANVAS_RESTORED_AT_KEY);
          if (typeof restoredAt === "number") {
            // This runs inside Yjs's `afterAllTransactions`: a throw would
            // escape `Y.applyUpdate` and skip the document's other listeners.
            try {
              deps.onRestored?.(restoredAt);
            } catch (error) {
              console.warn(
                "flow: the listener of a restore from elsewhere failed",
                error
              );
            }
          }
          return;
        }
        const target = bound;
        if (
          due !== null &&
          target !== null &&
          due === target.um.undoStack.at(-1)
        ) {
          neutralise(target);
        }
      };
      doc.on("afterTransaction", onTransaction);
      doc.on("afterAllTransactions", onAllTransactions);
      bound = {
        doc,
        um,
        nodes,
        edges,
        bridge,
        stopListening: () => {
          doc.off("afterTransaction", onTransaction);
          doc.off("afterAllTransactions", onAllTransactions);
        },
      };
      lastKey = null;
      lastPromptAt = null;
      publish();
    },
    detach: () => {
      dropOpenSteps();
      breakPending = false;
      restoring.clear();
      lastKey = null;
      lastPromptAt = null;
      neutraliseDue = null;
      bound?.stopListening();
      bound?.um.destroy();
      bound = null;
      publish();
    },
  };
}
