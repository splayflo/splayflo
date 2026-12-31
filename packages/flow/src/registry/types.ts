import type { LlmModality } from "@splayflo/models";
import type { Edge, Node, NodeTypes, XYPosition } from "@xyflow/react";
import type * as React from "react";
import type { NameSourceFn } from "@/nodes/nameSources/types";

export type ConnectionGraph = { nodes: Node[]; edges: Edge[] };
export type PrepareConnectionGraph = (
  graph: ConnectionGraph,
  addedEdgeIds: ReadonlySet<string>
) => ConnectionGraph;

type TargetHandleAliases = Readonly<
  Record<string, string | Readonly<Record<string, string>>>
>;

export type FlowConnectionContext = {
  sourceData?: Record<string, unknown>;
};

export type IsValidFlowConnectionFn = (
  sourceKind: string | undefined,
  sourceHandle: string | null | undefined,
  targetKind: string | undefined,
  targetHandle: string | null | undefined,
  context?: FlowConnectionContext
) => boolean;

/**
 * One object of a node with an editor of its own, and the parts its undo
 * history covers (Yjs editor model spec §4). Its key is `<node id>:<name>`.
 * The parts of two objects never overlap, and every part is undoable on the
 * canvas too: its data keys in `undoableDataKeys`, its edge keys among
 * `UNDOABLE_EDGE_DATA_KEYS`. Never a part: geometry, the node itself, or
 * anything outside the node and the wires into it.
 */
export type ObjectParts = {
  name: string;
  /** A data key holding Yjs text (a `fragmentDataKeys` key). */
  fragmentKey?: string;
  /** Data keys of the node. */
  dataKeys?: readonly string[];
  /**
   * The wires into input sockets: adding, removing and reordering them, and
   * each socket's own data keys. One list, not one object per socket: a step
   * that touches two sockets of the same editor is still that object's own.
   */
  sockets?: readonly { handle: string; edgeDataKeys: readonly string[] }[];
};

/**
 * Node definition before a component is bound. Domains build these (e.g. via
 * {@link createViewerNodeDefinition}), then map components at registry-assembly
 * time to produce a full {@link FlowNodeDefinition}.
 */
export type FlowNodeSpec<
  TState extends Record<string, unknown>,
  Kind extends string = string,
> = {
  kind: Kind;
  title: string;
  pickerLabel?: string;
  pickerGroup?: string;
  /** A new card needs this catalog reply to choose its starting model. */
  initialModelModality?: LlmModality;
  /** Alternate authoring defaults for the same registered kind. */
  pickerPresets?: readonly {
    label: string;
    modelRef: string;
    createState: () => TState;
  }[];
  defaultPosition: XYPosition;
  initialWidth?: number;
  initialHeight?: number;
  /**
   * How the initial size is applied to a created node.
   *
   * `"pinned"` (default) writes React Flow's `width`/`height`, which become
   * inline styles the node keeps for life — right for a card the user resizes
   * or one whose body fills the box (viewer, text editor).
   *
   * `"hint"` writes `initialWidth`/`initialHeight`, which React Flow uses only
   * until the node is measured and then discards. Use it for a card that hugs
   * its content: a pinned height leaves the node element taller than what is
   * drawn, so the selection box and click target run past the card's bottom
   * edge.
   */
  sizing?: "pinned" | "hint";
  nameSource?: NameSourceFn;
  /** Registered and renderable, but absent from `registry.order`. */
  hidden?: boolean;
  /** Opt in to reader playback/inspection. The kind must guard every mutation. */
  allowReaderInspection?: boolean;
  /**
   * Output handle → the name its row shows. A kind with two or more names has
   * its wires labeled with the output's name downstream (`getSourceLabel`).
   */
  outputLabels?: Readonly<Record<string, string>>;
  /**
   * Data keys the user sets, which canvas undo restores. An allow-list on
   * purpose: a key nobody declares is not undoable, which is visible and
   * safe, while a forgotten system key (`videoBatch`) would be reverted.
   */
  undoableDataKeys?: readonly string[];
  /**
   * Data keys every device keeps to itself, out of the canvas document: a
   * value this device recomputes (free-node output, a history cursor's
   * projection) or its own view state. A key nobody declares syncs, which is
   * visible and harmless; a forgotten synced key would lose data on other
   * devices (Yjs editor model spec, Decisions, row 5).
   */
  localDataKeys?: readonly string[];
  /**
   * String data keys that are Yjs text in the canvas document: each is a
   * `Y.XmlFragment` there, edited through y-tiptap, and markdown everywhere
   * else (Yjs editor model spec §5). Only Muse's LLM kinds set it, through
   * `createLlmNodeDefinition`'s `promptFragments`.
   */
  fragmentDataKeys?: readonly string[];
  /**
   * The node's objects with an editor of their own, each with an undo history
   * that is a view of the canvas history (Yjs editor model spec §4). Each
   * `fragmentDataKeys` key is an object already, named after the key; declare
   * only the others. Parallax Scene's full screen is the first user; Compose's scene is the second.
   */
  objectHistories?: (node: Node) => readonly ObjectParts[];
  /**
   * The modality of the LLM history this kind's node keeps: the `modality`
   * its component gives `useLlmHistory`, whose repair drops the versions it
   * cannot hold. Adoption runs that repair outside the editor and reads the
   * modality here (sync spec §7, `prepareCanvasForAdoption`). Absent: the
   * kind keeps no LLM history, and a record under it is carried unrepaired.
   * `createLlmNodeDefinition` and `createVideoUpscaleNodeDefinition` set it.
   */
  llmHistoryModality?: LlmModality;
  /**
   * Input handles a cascade blocks on when the source wired to them cannot
   * produce. Not "must be wired": an unwired socket never blocks. Merged into
   * the registry's `requiredInputHandles` for this kind, so a node that knows
   * its own sockets declares them once for every app.
   */
  requiredInputs?: readonly string[];
  /**
   * Whether a wire into this node is set aside: drawn and kept, but no part
   * of a cascade, so the node behind it is never run for this node (a
   * generate node's or Parallax Scene's Exclude). Absent, every wire counts.
   * `targetData` is the target node's own data (undefined when it is not a
   * record), for a node that sets its wire aside by what it holds: the 3D
   * Model node, once it holds a model.
   */
  isExcludedInput?: (
    edge: {
      sourceHandle?: string | null;
      targetHandle?: string | null;
      data?: unknown;
    },
    targetData: Record<string, unknown> | undefined,
    hasInputWire?: (handle: string) => boolean
  ) => boolean;
  /**
   * The wires this node starts with when it is created by pulling a wire out
   * of another node's output, in place of the one wire into its first
   * matching input. Muse's Depth Preview reads the images going into the
   * dragged node to fill both of its sockets. An empty list, or wires that
   * fail validation, leave the one default wire.
   */
  wiresFromDrag?: (drag: DragWireContext) => readonly DragWire[];
  /**
   * A panel of the node's own, rendered beside the canvas while it is open
   * (`openFlowPanel(nodeId)`, the node then being the active card):
   * `FlowEditor` portals it into its `panelHost`, inside the editor's
   * providers and the sliding curtain, in an owner tab only. Muse's chat is
   * the first user.
   */
  panel?: React.ComponentType<FlowNodePanelProps>;
  /**
   * Something the node keeps up outside the canvas (Muse's published page)
   * that deleting it takes down. Every delete site asks `question` first
   * while `isUp`: a node delete (the close button, a selection delete) and
   * a canvas delete from the switcher.
   */
  takedown?: NodeTakedown;
  createState: () => TState;
  inputs: readonly string[];
  outputs: readonly string[];
};

/**
 * How a node kind takes down what it keeps up before it is deleted. A node
 * delete takes it down, writes `downData` (on `documentKeys`, as a strict
 * write) when that worked, then deletes; a takedown that failed, or a write
 * that failed, still deletes, leaving the data as it was. A canvas delete
 * takes it down once the canvas is gone.
 */
export type NodeTakedown = {
  /** Whether the node's data says the thing is up now. */
  isUp: (data: Record<string, unknown>) => boolean;
  /** The question a delete asks first, answered by a "Delete" action. */
  question: string;
  /** What a node delete shows while the takedown runs, until the node goes. */
  progress: string;
  /** Takes it down. Never rejects; true when the thing went. */
  takeDown: (data: Record<string, unknown>) => Promise<boolean>;
  /** The node's data once the thing is down. */
  downData: (data: Record<string, unknown>) => Record<string, unknown>;
  /** The data keys `downData` builds on, handed to the strict write. */
  documentKeys: readonly string[];
};

/** What a kind's `panel` is given: the open node, and how to close it. */
export type FlowNodePanelProps = { nodeId: string; onClose(): void };

/** What `wiresFromDrag` sees of the node a wire was pulled out of. */
export type DragWireContext = {
  from: { nodeId: string; handle: string };
  /** The wires into that node it counts, each with the datatype it carries now. */
  wiresIntoFrom: readonly {
    source: string;
    sourceHandle: string | null;
    datatype: string | undefined;
  }[];
};

/** One wire into the new node. */
export type DragWire = {
  source: string;
  sourceHandle: string | null;
  targetHandle: string;
};

export type FlowNodeDefinition<TState extends Record<string, unknown>> =
  FlowNodeSpec<TState> & {
    /** React Flow node component rendered for this kind. */
    component: NodeTypes[string];
  };

export type FlowRegistryConfig<TState extends Record<string, unknown>> = {
  definitions: readonly FlowNodeDefinition<TState>[];
  /** Kinds omitted from the editor projection while their saved data is kept. */
  retiredNodeKinds?: ReadonlySet<string>;
  /** Domain-owned connection-validity authority. */
  isValidConnection: IsValidFlowConnectionFn;
  /** Transform the newly appended wires of one user gesture, in its history step. */
  prepareConnectionGraph?: PrepareConnectionGraph;
  /** Datatype per output handle (drives viewer renderer resolution). */
  handleDatatypes: Readonly<Record<string, string>>;
  /**
   * Output handles whose datatype is read off the source node's live data
   * rather than `handleDatatypes` (a generate node's kind, a reduce node's
   * materialized value). Undefined falls back to the static entry.
   */
  dynamicOutputDatatypes?: Readonly<
    Record<string, (data: Record<string, unknown>) => string | undefined>
  >;
  /** Node kind → required input handles for cascade runs. */
  requiredInputHandles?: Readonly<Record<string, readonly string[]>>;
  /** Target handles where a new edge replaces the existing one. */
  singleInputHandles?: ReadonlySet<string>;
  /**
   * Target handles a group wire never connects to. A node whose one socket
   * takes every kind lists its other inputs here, so a group dropped on it
   * always lands on that socket. A single wire still reaches them.
   */
  groupExcludedHandles?: ReadonlySet<string>;
  /**
   * Source kind → target handles where a group wire brings every output of
   * that kind that fits, not only its first (Muse: Compose into a
   * generator's Inputs). A single-wire target still takes one wire.
   */
  groupAllOutputs?: Readonly<Record<string, ReadonlySet<string>>>;
  /** Legacy target → current target, optionally keyed by source handle when the old target is still in use. */
  targetHandleAliases?: TargetHandleAliases;
  /** Output handles no node has any more; saved edges from them are dropped
   *  in the same pass as `targetHandleAliases`. */
  removedSourceHandles?: ReadonlySet<string>;
  /** Output handles that can serve a whole collection, not only the cursor. */
  collectionOutputs?: ReadonlySet<string>;
  /** Output handles whose collection capability depends on their own data. */
  dynamicCollectionOutputs?: Readonly<
    Record<string, (data: Record<string, unknown>) => boolean>
  >;
  /** Target handles that only accept a collection-capable source. */
  collectionRequiredInputs?: ReadonlySet<string>;
  /** Node kind that receives files imported by drop, picker or paste. */
  mediaImportKind?: string;
  /**
   * Node kind that receives text files dropped on the open canvas. Read only
   * when `mediaImportKind` is set: the text files ride the media importer.
   */
  textImportKind?: string;
  /**
   * Node kind that receives GLB and FBX files dropped on the open canvas.
   * Read only when `mediaImportKind` is set, as `textImportKind` is.
   */
  modelImportKind?: string;
};

export type FlowRegistry<TState extends Record<string, unknown>> = {
  definitions: ReadonlyMap<string, FlowNodeDefinition<TState>>;
  retiredNodeKinds?: ReadonlySet<string>;
  /** Picker/menu order — definition order as given. */
  order: readonly string[];
  /** Derived React Flow nodeTypes map. */
  nodeTypes: NodeTypes;
  isValidConnection: IsValidFlowConnectionFn;
  prepareConnectionGraph?: PrepareConnectionGraph;
  handleDatatypes: Readonly<Record<string, string>>;
  dynamicOutputDatatypes: Readonly<
    Record<string, (data: Record<string, unknown>) => string | undefined>
  >;
  requiredInputHandles: Readonly<Record<string, readonly string[]>>;
  singleInputHandles: ReadonlySet<string>;
  groupExcludedHandles: ReadonlySet<string>;
  groupAllOutputs: Readonly<Record<string, ReadonlySet<string>>>;
  targetHandleAliases: TargetHandleAliases;
  removedSourceHandles: ReadonlySet<string>;
  collectionOutputs: ReadonlySet<string>;
  dynamicCollectionOutputs: Readonly<
    Record<string, (data: Record<string, unknown>) => boolean>
  >;
  collectionRequiredInputs: ReadonlySet<string>;
  mediaImportKind: string | undefined;
  textImportKind: string | undefined;
  modelImportKind: string | undefined;
};
