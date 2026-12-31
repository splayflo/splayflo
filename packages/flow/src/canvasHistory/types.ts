import type { NodeIncarnation } from "@splayflo/sync";
import type { Edge, Node } from "@xyflow/react";
import type { ReadableAtom } from "nanostores";
import type * as Y from "yjs";
import type { ObjectParts } from "@/registry/types";

/** "all" covers every node; a map names nodes, and "all" inside it every field. */
export type ScopeSelection<TField extends string> =
  | "all"
  | ReadonlyMap<string, readonly TField[] | "all">;

export type StepScope = {
  /** Added and removed nodes and edges. */
  structure: boolean;
  /**
   * The order of the surviving edges: the fan-in numbering, which the roster
   * reorders. Node stacking order is not history's business.
   */
  order: boolean;
  data: ScopeSelection<string>;
};

export type IndexedElement<TElement> = {
  index: number;
  element: TElement;
};

export type NodeFieldChange = {
  id: string;
  /** Always `data.${key}`. */
  field: string;
  from: unknown;
  to: unknown;
};

export type CanvasPatch = {
  nodes: {
    added: readonly IndexedElement<Node>[];
    removed: readonly IndexedElement<Node>[];
    changed: readonly NodeFieldChange[];
  };
  edges: {
    changed?: readonly NodeFieldChange[];
    added: readonly IndexedElement<Edge>[];
    removed: readonly IndexedElement<Edge>[];
    /** Present only when the order of the surviving edges changed. */
    order?: { from: readonly string[]; to: readonly string[] };
  };
};

/** The data keys a node kind lets the user set. */
export type UndoableKeysOf = (node: Node) => readonly string[];

/** A node's objects with an undo history of their own (spec §4). */
export type ObjectsOf = (node: Node) => readonly ObjectParts[];

/**
 * One object's way into the canvas history (spec §4, "Interface"): its most
 * recent step on each stack, undone or redone alone.
 */
export type ObjectHistory = {
  undo(): void;
  redo(): void;
  /** True while the most recent step touching the object on that stack is the object's own. */
  canUndo(): boolean;
  canRedo(): boolean;
  /** Calls `listener` on every stack change; returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
};

export type StepLabel = string | ((patch: CanvasPatch) => string);

export type RecordOptions = {
  scope?: StepScope;
  coalesceKey?: string;
  flush?: boolean;
};

/** A structural history action awaiting the storage guard for these live cards. */
export type StructuralHistoryStep = {
  kind: "undo" | "redo";
  doc: Y.Doc;
  /** The local Yjs transaction's origin, for tracking its specific durable row. */
  origin: Y.UndoManager;
  targets: readonly { nodeId: string; incarnation: NodeIncarnation }[];
  /** Applies synchronously if this stack item and its targets are still current. */
  apply: () => boolean;
};

export type CanvasHistory = {
  record<TResult>(
    label: StepLabel,
    fn: () => TResult,
    options?: RecordOptions
  ): TResult;
  breakCoalescing(): void;
  setEnabled(enabled: boolean): void;
  undo(): void;
  redo(): void;
  isRestoring(): boolean;
  restoredIds(): ReadonlySet<string>;
  $labels: ReadableAtom<{ undoLabel: string | null; redoLabel: string | null }>;
};

/**
 * One write the canvas document bridge is about to make that an open step may
 * take (Yjs editor model spec §3, "Scope"). A field is always `data.<key>`;
 * `from` is the document's value before the write. A removed element is the
 * store object that left.
 */
export type StepChange =
  | {
      type: "field";
      kind: "node";
      element: Node;
      field: string;
      from: unknown;
      to: unknown;
    }
  | {
      type: "field";
      kind: "edge";
      element: Edge;
      field: string;
      from: unknown;
      to: unknown;
    }
  | { type: "added" | "removed"; kind: "node"; element: Node; index: number }
  | { type: "added" | "removed"; kind: "edge"; element: Edge; index: number }
  | { type: "order"; from: readonly string[]; to: readonly string[] };

/**
 * An open step as the bridge sees it: the origin of its transactions. `seq`
 * orders steps by when they opened.
 */
export type StepOrigin = { readonly key: string; readonly seq: number };

/** What the bridge asks of the canvas history during a pass (spec §2, "Transactions"). */
export type CanvasSteps = {
  /** The open step that takes this write, or null: the write is local. */
  stepFor: (change: StepChange) => StepOrigin | null;
  /** Runs one step's writes in one transaction with the step as its origin. */
  write: (
    step: StepOrigin,
    run: () => void,
    changes: readonly StepChange[]
  ) => void;
  /** Called at the end of every store pass, even one that wrote nothing. */
  afterPass: () => void;
  /** The node ids an undo or redo patched into the store (`restoredIds`). */
  patched: (nodeIds: Iterable<string>) => void;
  /** True while the history applies an undo whose values the store already holds. */
  isSilent: () => boolean;
};
