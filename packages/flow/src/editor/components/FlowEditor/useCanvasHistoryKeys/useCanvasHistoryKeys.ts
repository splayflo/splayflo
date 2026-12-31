import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { matchHistoryShortcut } from "@/canvasHistory/matchHistoryShortcut";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";

/**
 * One document `keydown` listener for Cmd+Z / Shift+Cmd+Z / Cmd+Y, registered
 * only while `writerStatus === "owner"` — the same gate as the Cmd+G
 * listener. A text field's own undo, and an open modal overlay, both take
 * priority over the canvas.
 */
export function useCanvasHistoryKeys(writerStatus: CanvasWriterStatus): void {
  const history = useCanvasHistory();
  React.useEffect(() => {
    if (writerStatus !== "owner") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const action = matchHistoryShortcut(event);
      if (action === null) {
        return;
      }
      // A text field keeps its own undo, and an overlay owns its own surface.
      if (isTypingTarget(event.target) || isOverlayTarget(event.target)) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]') !== null) {
        return;
      }
      event.preventDefault();
      if (action === "undo") {
        history.undo();
        return;
      }
      history.redo();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [history, writerStatus]);
}
