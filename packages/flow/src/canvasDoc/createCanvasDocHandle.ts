import type { Edge, Node } from "@xyflow/react";
import { atom } from "nanostores";
import type { Doc } from "yjs";
import { createYjsCanvasHistory } from "@/canvasHistory/createYjsCanvasHistory";
import type {
  ObjectsOf,
  StructuralHistoryStep,
  UndoableKeysOf,
} from "@/canvasHistory/types";
import { clearStaleDragFlags } from "./clearStaleDragFlags";
import { fieldOf } from "./fieldOf";
import { readDataValue } from "./readDataValue";
import { readPromptFragment } from "./readPromptFragment";
import type { CanvasDocBridge, CanvasDocHandle, FrameScheduler } from "./types";

/**
 * One per mounted editor, created once (spec Decisions, row 22). It holds
 * the canvas history, so the recorder never changes identity when
 * `useReactFlow()`'s object does, and the slot the provider attaches a bridge
 * to. Attaching binds the history's undo manager to the new document;
 * detaching drops it, so each attach starts with empty stacks.
 */
export function createCanvasDocHandle(deps: {
  getNodes: () => Node[];
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  setEdges: (updater: (edges: Edge[]) => Edge[]) => void;
  undoableKeysOf: UndoableKeysOf;
  flush: (run: () => void) => void;
  requestFrame: FrameScheduler;
  scheduleRestoreRelease: (run: () => void) => void;
  hasVideoLedger: (node: Node) => boolean;
  guardStructuralStep?: (step: StructuralHistoryStep) => Promise<void>;
  notify: (message: string) => void;
  /** The clock of the prompt pause; the page's own when not given. */
  now?: () => number;
  /** Each node's objects with an undo history of their own (spec §4). */
  objectsOf?: ObjectsOf;
  /** Another device's restore reset the canvas's undo (versions spec §7). */
  onRestored?: (restoredAt: number) => void;
}): CanvasDocHandle {
  const history = createYjsCanvasHistory({
    getNodes: deps.getNodes,
    setNodes: deps.setNodes,
    undoableKeysOf: deps.undoableKeysOf,
    flush: deps.flush,
    scheduleRestoreRelease: deps.scheduleRestoreRelease,
    hasVideoLedger: deps.hasVideoLedger,
    guardStructuralStep: deps.guardStructuralStep,
    notify: deps.notify,
    now: deps.now ?? (() => performance.now()),
    objectsOf: deps.objectsOf,
    onRestored: deps.onRestored,
  });
  const $doc = atom<Doc | null>(null);
  let bridge: CanvasDocBridge | null = null;
  const held = new Set<string>();
  const fitting = new Set<string>();
  const pointers = new Set<number>();
  const quietListeners = new Set<() => void>();

  return {
    live: true,
    $doc,
    history,
    steps: history.steps,
    setNodes: deps.setNodes,
    setEdges: deps.setEdges,
    requestFrame: deps.requestFrame,
    settle: (snapshot) =>
      bridge === null ? snapshot : bridge.settle(snapshot),
    hasPendingGeometry: () => bridge?.hasPendingGeometry() ?? false,
    promptFragment: (nodeId, key) =>
      readPromptFragment($doc.get(), nodeId, key),
    dataValue: (nodeId, key) => readDataValue($doc.get(), nodeId, key),
    objectHistory: history.objectHistory,
    setHeld: (ids) => {
      held.clear();
      for (const id of ids) {
        held.add(id);
      }
    },
    onQuietWrite: (listener) => {
      quietListeners.add(listener);
      return () => {
        quietListeners.delete(listener);
      };
    },
    quietWritten: () => {
      for (const listener of quietListeners) {
        listener();
      }
    },
    reportCardFit: (nodeId, moving) => {
      if (moving) {
        fitting.add(nodeId);
      } else {
        fitting.delete(nodeId);
      }
    },
    isInMotion: (nodes, nodeId) =>
      nodes.some(
        (node) =>
          (nodeId === undefined || node.id === nodeId) &&
          (held.has(node.id) ||
            fitting.has(node.id) ||
            (pointers.size > 0 &&
              (node.dragging === true || node.resizing === true)))
      ),
    attach: (doc, next) => {
      bridge = next;
      history.attach(doc, next);
      $doc.set(doc);
    },
    detach: () => {
      history.detach();
      bridge = null;
      $doc.set(null);
    },
    trackPointers: (target) => {
      const down = (event: Event) => {
        const pointerId = fieldOf(event, "pointerId");
        if (typeof pointerId === "number") {
          pointers.add(pointerId);
        }
      };
      const up = (event: Event) => {
        const pointerId = fieldOf(event, "pointerId");
        if (
          typeof pointerId !== "number" ||
          !pointers.delete(pointerId) ||
          pointers.size > 0
        ) {
          return;
        }
        // React Flow ends a drag on `mouseup`/`touchend`, after `pointerup`.
        // Clearing the flags now would let the frame refit run before the
        // drop resolves its members; one frame later what is still flagged
        // is a leftover.
        deps.requestFrame(() => {
          if (pointers.size === 0) {
            deps.setNodes(clearStaleDragFlags);
          }
        });
      };
      target.addEventListener("pointerdown", down, true);
      target.addEventListener("pointerup", up, true);
      target.addEventListener("pointercancel", up, true);
      return () => {
        target.removeEventListener("pointerdown", down, true);
        target.removeEventListener("pointerup", up, true);
        target.removeEventListener("pointercancel", up, true);
        pointers.clear();
      };
    },
  };
}
