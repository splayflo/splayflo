import { atom } from "nanostores";
import * as React from "react";
import type { CanvasHistory } from "./types";

const EMPTY_IDS: ReadonlySet<string> = new Set();

/**
 * Outside a `<FlowEditor>` — Storybook, a node isotest, anything that mounts
 * a node component in isolation — there is no recorder to join. `record`
 * still has to run `fn` (node code calls it unconditionally, with no guard),
 * it just never pushes a step.
 */
function createInertHistory(): CanvasHistory {
  return {
    record: (_label, fn) => fn(),
    breakCoalescing: () => undefined,
    setEnabled: () => undefined,
    undo: () => undefined,
    redo: () => undefined,
    isRestoring: () => false,
    restoredIds: () => EMPTY_IDS,
    $labels: atom({ undoLabel: null, redoLabel: null }),
  };
}

// Hoisted so every caller with no provider shares one recorder and one
// `$labels` atom, instead of each render building a fresh atom whose new
// snapshot object `useSyncExternalStore` would treat as a change on every
// render -- an infinite render loop for anything subscribed to `$labels`.
const INERT_HISTORY = createInertHistory();

const CanvasHistoryContext = React.createContext<CanvasHistory | null>(null);

export function CanvasHistoryProvider({
  history,
  children,
}: {
  history: CanvasHistory;
  children: React.ReactNode;
}) {
  return (
    <CanvasHistoryContext.Provider value={history}>
      {children}
    </CanvasHistoryContext.Provider>
  );
}

/**
 * Returns the mounted `<FlowEditor>`'s recorder, or an inert one that only
 * runs the work — never throws. See `createInertHistory` above for why a
 * missing provider must not be an error.
 */
export function useCanvasHistory(): CanvasHistory {
  const history = React.useContext(CanvasHistoryContext);
  return history ?? INERT_HISTORY;
}
