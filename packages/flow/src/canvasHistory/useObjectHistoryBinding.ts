import * as React from "react";
import { matchHistoryShortcut } from "./matchHistoryShortcut";
import type { ObjectHistory } from "./types";

export type ObjectHistoryBinding = {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /**
   * Cmd+Z, Shift+Cmd+Z and Cmd+Y (by the physical key on other layouts): runs
   * the object's undo or redo and prevents the browser's. True for those keys
   * even with nothing to undo, so the canvas never takes them.
   */
  handleKey: (event: KeyboardEvent) => boolean;
};

/**
 * Connect a full-screen editor to one object’s undo history. Memoize
 * `useCanvasDoc().objectHistory(key)` to keep `history` stable across renders.
 */
export function useObjectHistoryBinding(
  history: ObjectHistory
): ObjectHistoryBinding {
  const canUndo = React.useSyncExternalStore(
    history.subscribe,
    history.canUndo,
    history.canUndo
  );
  const canRedo = React.useSyncExternalStore(
    history.subscribe,
    history.canRedo,
    history.canRedo
  );
  const handleKey = React.useCallback(
    (event: KeyboardEvent) => {
      const command = matchHistoryShortcut(event);
      if (command === null) {
        return false;
      }
      event.preventDefault();
      if (command === "undo") {
        history.undo();
      } else {
        history.redo();
      }
      return true;
    },
    [history]
  );
  return {
    undo: history.undo,
    redo: history.redo,
    canUndo,
    canRedo,
    handleKey,
  };
}
