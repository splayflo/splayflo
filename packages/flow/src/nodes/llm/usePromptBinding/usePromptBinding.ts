import { useStore } from "@nanostores/react";
import type { PromptEditorBinding } from "@splayflo/uikit";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";

/**
 * A prompt's binding to its Yjs text and its own undo history (Yjs editor
 * model spec §5, "Which prompt is bound"), or undefined: outside an editor,
 * for a kind whose prompts are strings, and while `bound` is false (a wired
 * prompt shows its source's text read-only). A new document (a re-attach)
 * or a new fragment (a card an undo put back) gives a new binding.
 */
export function usePromptBinding(
  nodeId: string,
  key: string,
  bound: boolean
): PromptEditorBinding | undefined {
  const canvasDoc = useCanvasDoc();
  const doc = useStore(canvasDoc.$doc);
  const fragment =
    bound && doc !== null ? canvasDoc.promptFragment(nodeId, key) : null;
  return React.useMemo(() => {
    if (fragment === null) {
      return undefined;
    }
    const history = canvasDoc.objectHistory(`${nodeId}:${key}`);
    return {
      fragment,
      undo: history.undo,
      redo: history.redo,
      canUndo: history.canUndo,
      canRedo: history.canRedo,
      subscribe: history.subscribe,
    };
  }, [canvasDoc, fragment, key, nodeId]);
}
