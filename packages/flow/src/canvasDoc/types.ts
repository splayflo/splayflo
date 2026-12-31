import type { Edge, Node } from "@xyflow/react";
import type { ReadableAtom } from "nanostores";
import type { Doc, ID, XmlFragment } from "yjs";
import type {
  CanvasHistory,
  CanvasSteps,
  ObjectHistory,
} from "@/canvasHistory/types";

export type ElementKind = "node" | "edge";

export type FlowElement = { id: string; data?: Record<string, unknown> };

export type FlowLists = { nodes: Node[]; edges: Edge[] };

export type FieldClassifier = {
  isLocalDataKey: (node: Node, key: string) => boolean;
  /** The node's data keys that are Yjs text in the document (`fragmentDataKeys`). */
  fragmentKeysOf: (node: Node) => readonly string[];
};

export type CanvasDocStore = {
  getState: () => FlowLists;
  subscribe: (
    listener: (state: FlowLists, previous: FlowLists) => void
  ) => () => void;
};

export type CanvasDocMotion = {
  /** True while any node (or the one named) is dragged, resized, held by the spring or fitting its card. */
  isInMotion: (nodes: readonly Node[], nodeId?: string) => boolean;
};

/** Runs `run` on the next animation frame; returns a cancel. */
export type FrameScheduler = (run: () => void) => () => void;

/**
 * Which way the bridge copies (sync spec §9, "A reader writes nothing"; row
 * 25). An owner's bridge keeps the document and the store in step both ways;
 * a reader's applies the document to the store and never the store to the
 * document.
 */
export type CanvasDocBridgeMode = "owner" | "reader";

export type CanvasDocBridgeDeps = {
  doc: Doc;
  store: CanvasDocStore;
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  classifier: FieldClassifier;
  retiredNodeKinds?: ReadonlySet<string>;
  onRemotePresence?: (kind: ElementKind, presence: RemotePresence) => void;
  motion: CanvasDocMotion;
  requestFrame: FrameScheduler;
  /** The canvas history's side of a pass: which open step takes a write. */
  steps: CanvasSteps;
  /** Called after a quiet frame changed geometry in the document, so `settle` answers differently. */
  onQuietWrite?: () => void;
  /**
   * A prompt string changed in the store that the bridge did not write: no
   * path copies a store string into a fragment (spec §5, "A string written to
   * a prompt key by other code"). The provider logs it in development.
   */
  onForeignPromptWrite?: (nodeId: string, key: string) => void;
  /** Fixed for the bridge's life; `"owner"` when absent. */
  mode?: CanvasDocBridgeMode;
  /**
   * The snapshot `load` built from a stored document the editor attaches
   * (`lease.document.loaded`, sync spec §7): the bridge catches the store up
   * to the document at construction (§9, "Catching up at attach"). Absent
   * for a document built from the store (3.2), which needs none.
   */
  loaded?: FlowLists;
};

export type RemotePresence = {
  added: readonly string[];
  removed: readonly string[];
};

export type CanvasDocBridge = {
  /** Copies one store change into the document (subscribe it to the store). */
  onStoreChange: (state: FlowLists, previous: FlowLists) => void;
  /** The snapshot with resting geometry swapped in (Task 6). */
  settle: <T extends { nodes: Node[] }>(snapshot: T) => T;
  hasPendingGeometry: () => boolean;
  lastLocalNode: (id: string) => Node | undefined;
  lastLocalEdge: (id: string) => Edge | undefined;
  /** A node as the store holds it, else its last local copy. */
  nodeOf: (id: string) => Node | undefined;
  /** An edge as the store holds it, else its last local copy. */
  edgeOf: (id: string) => Edge | undefined;
  /** Drops each last local copy whose deleted map `keep` says no undo or redo item can bring back. */
  pruneLastLocal: (keep: (deleted: ID) => boolean) => void;
  /** Stops every callback; the caller destroys the document. */
  detach: () => void;
};

export type CanvasDoc = {
  /** False for the inert value outside an editor. */
  live: boolean;
  /** The attached document, or null before attach and after detach. */
  $doc: ReadableAtom<Doc | null>;
  /** A prompt's Yjs text in the attached document, or null (spec §5, "Which prompt is bound"). */
  promptFragment: (nodeId: string, key: string) => XmlFragment | null;
  /**
   * The value a node's data `key` holds in the attached document, as plain
   * JSON (sync spec §9 claims, §10 ledger): it holds every merged update,
   * including a remote one still in React Flow's queue, which the store
   * lacks until the queue drains. `undefined` when the node, its data or the
   * key is absent, and for a prompt (Yjs text: `promptFragment`). Ask for a
   * synced key: a local key is not written to the document. With no document
   * attached (`INERT_CANVAS_DOC`, before attach, after detach) it answers
   * `undefined` too, so a caller that must tell "no document" from "absent"
   * checks `$doc` first. The value is the document's own object, the one the
   * store receives: read it, never change it.
   */
  dataValue: (nodeId: string, key: string) => unknown;
  /** One object's undo history, a view of the canvas history (spec §4); inert outside an editor. */
  objectHistory: (objectKey: string) => ObjectHistory;
  settle: <T extends { nodes: Node[] }>(snapshot: T) => T;
  hasPendingGeometry: () => boolean;
  /** The gravity spring's held nodes (useGravity's onHeldChange). */
  setHeld: (ids: ReadonlySet<string>) => void;
  /** A viewer's card-fit animation started (true) or ended (false). */
  reportCardFit: (nodeId: string, moving: boolean) => void;
  /**
   * Calls `listener` each time a quiet frame changes geometry in the
   * document, which changes what `settle` returns. Returns an unsubscribe.
   */
  onQuietWrite: (listener: () => void) => () => void;
};

export type CanvasDocHandle = CanvasDoc &
  CanvasDocMotion & {
    history: CanvasHistory;
    /** The history's side of the bridge's passes; the provider hands it to the bridge. */
    steps: CanvasSteps;
    setNodes: (updater: (nodes: Node[]) => Node[]) => void;
    setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
    requestFrame: FrameScheduler;
    attach: (doc: Doc, bridge: CanvasDocBridge) => void;
    /** The bridge's `onQuietWrite`: tells every `onQuietWrite` listener. */
    quietWritten: () => void;
    detach: () => void;
    /** Counts pointers down on `target`; when the last lifts, clears leftover drag flags. Returns a stop. */
    trackPointers: (
      target: Pick<Window, "addEventListener" | "removeEventListener">
    ) => () => void;
  };
