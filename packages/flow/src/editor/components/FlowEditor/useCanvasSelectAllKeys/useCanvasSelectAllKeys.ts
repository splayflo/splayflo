import type { Edge, Node } from "@xyflow/react";
import * as React from "react";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isSelectAllShortcut } from "@/utils/isSelectAllShortcut/isSelectAllShortcut";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";
import { markAllSelected } from "@/utils/markAllSelected/markAllSelected";

type SelectableReactFlow = {
  setNodes: (update: (nodes: Node[]) => Node[]) => void;
  setEdges: (update: (edges: Edge[]) => Edge[]) => void;
};

/**
 * Cmd+A selects every node and edge instead of the page's text. Registered
 * only while `writerStatus === "owner"`, since a reader's canvas is not
 * selectable. A text field keeps its own select-all, and an open overlay
 * owns its own surface.
 */
export function useCanvasSelectAllKeys(
  reactFlow: SelectableReactFlow,
  writerStatus: CanvasWriterStatus
): void {
  React.useEffect(() => {
    if (writerStatus !== "owner") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSelectAllShortcut(event)) {
        return;
      }
      if (isTypingTarget(event.target) || isOverlayTarget(event.target)) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]') !== null) {
        return;
      }
      event.preventDefault();
      reactFlow.setNodes(markAllSelected);
      reactFlow.setEdges(markAllSelected);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [reactFlow, writerStatus]);
}
