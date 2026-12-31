import { atom } from "nanostores";
import type { Doc } from "yjs";
import type { ObjectHistory } from "@/canvasHistory/types";
import { useCanvasDocHandle } from "./CanvasDocHandleContext";
import type { CanvasDoc } from "./types";

/** An object history with nothing to undo or redo (spec §4, "Interface"). */
export const INERT_OBJECT_HISTORY: ObjectHistory = {
  undo: () => undefined,
  redo: () => undefined,
  canUndo: () => false,
  canRedo: () => false,
  subscribe: () => () => undefined,
};

/** Outside an editor (node tests, Storybook): no document, saves unchanged. */
export const INERT_CANVAS_DOC: CanvasDoc = {
  live: false,
  $doc: atom<Doc | null>(null),
  settle: (snapshot) => snapshot,
  hasPendingGeometry: () => false,
  promptFragment: () => null,
  dataValue: () => undefined,
  objectHistory: () => INERT_OBJECT_HISTORY,
  setHeld: () => undefined,
  reportCardFit: () => undefined,
  onQuietWrite: () => () => undefined,
};

export function useCanvasDoc(): CanvasDoc {
  return useCanvasDocHandle() ?? INERT_CANVAS_DOC;
}
