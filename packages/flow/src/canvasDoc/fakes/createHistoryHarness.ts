import type { Edge, Node } from "@xyflow/react";
import * as Y from "yjs";
import { createYjsCanvasHistory } from "@/canvasHistory/createYjsCanvasHistory";
import type {
  ObjectsOf,
  StructuralHistoryStep,
  UndoableKeysOf,
} from "@/canvasHistory/types";
import { buildCanvasDoc } from "../buildCanvasDoc";
import { createCanvasDocBridge } from "../createCanvasDocBridge";
import type { FieldClassifier, FlowLists } from "../types";
import { createFakeFlowStore } from "./createFakeFlowStore";
import { createManualFrames } from "./createManualFrames";

const NO_LOCAL_KEYS: FieldClassifier = {
  isLocalDataKey: () => false,
  fragmentKeysOf: () => [],
};

/**
 * The canvas history as the editor runs it, without React: a fake React Flow
 * store whose `setNodes`/`setEdges` queue, a document built from it, the real
 * bridge and the real Yjs history, attached. `flush` runs its work, then
 * drains the queue, as `flushSync` makes React Flow's layout effect do.
 */
export function createHistoryHarness(
  lists: FlowLists,
  options: {
    undoableKeysOf?: UndoableKeysOf;
    classifier?: FieldClassifier;
    retiredNodeKinds?: ReadonlySet<string>;
    hasVideoLedger?: (node: Node) => boolean;
    guardStructuralStep?: (step: StructuralHistoryStep) => Promise<void>;
    notify?: (message: string) => void;
    /** Called inside every flush, after the work and before the drain. */
    onFlush?: () => void;
    onForeignPromptWrite?: (nodeId: string, key: string) => void;
    objectsOf?: ObjectsOf;
    /** Called when another device's restore reset the history (`restoredAt`). */
    onRestored?: (restoredAt: number) => void;
    /**
     * A document that already holds `lists`, such as another device's copy
     * made with `Y.applyUpdate`: attached as it is, never built.
     */
    doc?: Y.Doc;
    /** The bridge catches the initially loaded lists up to the attached document. */
    loaded?: FlowLists;
  } = {}
) {
  const store = createFakeFlowStore(lists);
  const frames = createManualFrames();
  const classifier = options.classifier ?? NO_LOCAL_KEYS;
  const doc = options.doc ?? new Y.Doc();
  if (options.doc === undefined) {
    buildCanvasDoc(doc, store.getState(), classifier);
  }
  const releases: (() => void)[] = [];
  let flushes = 0;
  let time = 0;
  const history = createYjsCanvasHistory({
    getNodes: () => store.getState().nodes,
    setNodes: store.setNodes,
    undoableKeysOf: options.undoableKeysOf ?? (() => ["name"]),
    flush: (run) => {
      flushes += 1;
      run();
      options.onFlush?.();
      store.drain();
    },
    scheduleRestoreRelease: (run) => {
      releases.push(run);
    },
    hasVideoLedger: options.hasVideoLedger,
    guardStructuralStep: options.guardStructuralStep,
    notify: options.notify,
    now: () => time,
    objectsOf: options.objectsOf,
    onRestored: options.onRestored,
  });
  const bridge = createCanvasDocBridge({
    doc,
    store,
    setNodes: store.setNodes,
    setEdges: store.setEdges,
    classifier,
    retiredNodeKinds: options.retiredNodeKinds,
    motion: { isInMotion: () => false },
    requestFrame: frames.requestFrame,
    steps: history.steps,
    onForeignPromptWrite: options.onForeignPromptWrite,
    loaded: options.loaded,
  });
  store.subscribe(bridge.onStoreChange);
  history.attach(doc, bridge);
  history.setEnabled(true);
  const nodes = () => store.getState().nodes;
  const edges = () => store.getState().edges;
  const mapNodes = (change: (node: Node) => Node) =>
    store.write({ nodes: nodes().map(change) });
  return {
    store,
    doc,
    bridge,
    history,
    frames,
    nodes,
    edges,
    node: (id: string) => nodes().find((node) => node.id === id),
    flushCalls: () => flushes,
    /** Moves the history's clock on, as time passes between keystrokes. */
    advance: (ms: number) => {
      time += ms;
    },
    /** Runs the queued updaters, as React Flow's layout effect does. */
    drain: () => store.drain(),
    /** Runs the deferred release of an undo's restore window. */
    release: () => {
      for (const run of releases.splice(0)) {
        run();
      }
    },
    /** A direct store write, as React Flow's own changes and `flushSync`'d updaters land. */
    rename: (id: string, name: string) =>
      mapNodes((node) =>
        node.id === id ? { ...node, data: { ...node.data, name } } : node
      ),
    /** A rename through the queue, as `updateNodeData` writes. */
    queueRename: (id: string, name: string) =>
      store.setNodes((current) =>
        current.map((node) =>
          node.id === id ? { ...node, data: { ...node.data, name } } : node
        )
      ),
    setData: (id: string, data: Record<string, unknown>) =>
      mapNodes((node) => (node.id === id ? { ...node, data } : node)),
    move: (id: string, x: number) =>
      mapNodes((node) =>
        node.id === id ? { ...node, position: { x, y: node.position.y } } : node
      ),
    add: (node: Node) => store.write({ nodes: [...nodes(), node] }),
    remove: (id: string) =>
      store.write({
        nodes: nodes().filter((node) => node.id !== id),
        edges: edges().filter(
          (edge) => edge.source !== id && edge.target !== id
        ),
      }),
    setEdges: (next: Edge[]) => store.write({ edges: next }),
  };
}
