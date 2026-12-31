import type { Edge, Node, ReactFlowInstance } from "@xyflow/react";
import type { CanvasDoc } from "@/canvasDoc/types";
import { collectCopyPayload } from "@/clipboard/collectCopyPayload/collectCopyPayload";
import { FLOW_CLIPBOARD_MIME } from "@/clipboard/constants";
import {
  clearFlowClipboardMemory,
  setFlowClipboardMemory,
} from "@/clipboard/flowClipboardMemory/flowClipboardMemory";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";

export type FlowClipboardCopyContext = {
  writerStatus: CanvasWriterStatus;
  reactFlow: Pick<ReactFlowInstance<Node, Edge>, "getNodes" | "getEdges">;
  canvasId: string;
  settle?: CanvasDoc["settle"];
  resetPasteState: () => void;
  notify?: (message: string) => void;
};

export function onFlowCopy(
  event: ClipboardEvent,
  context: FlowClipboardCopyContext
): void {
  // A copy from a node's panel or another overlay is the browser's. Text
  // highlighted anywhere, the panel's included, is the browser's too; a
  // collapsed caret left in the panel is not, since clicking a canvas node
  // leaves it there and Cmd+C must then copy the node.
  if (
    context.writerStatus !== "owner" ||
    isTypingTarget(event.target) ||
    isOverlayTarget(event.target) ||
    (typeof window !== "undefined" &&
      window.getSelection()?.isCollapsed === false)
  ) {
    clearFlowClipboardMemory();
    return;
  }

  const result = collectCopyPayload(
    context.reactFlow.getNodes(),
    context.reactFlow.getEdges(),
    context.canvasId,
    context.settle
  );
  if (result === null || event.clipboardData === null) {
    clearFlowClipboardMemory();
    return;
  }

  const serialized = JSON.stringify(result.payload);
  if (serialized === undefined) {
    clearFlowClipboardMemory();
    return;
  }

  event.preventDefault();
  event.clipboardData.setData(FLOW_CLIPBOARD_MIME, serialized);
  setFlowClipboardMemory(result.payload);
  context.resetPasteState();
  if (result.historyPending) {
    context.notify?.("Some history was still loading and was not copied");
  }
}
