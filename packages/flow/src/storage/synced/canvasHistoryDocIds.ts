import {
  CANVAS_NODES,
  chatHistoryDocId,
  llmHistoryDocId,
  textHistoryDocId,
} from "@splayflo/sync";
import type * as Y from "yjs";

/**
 * The history documents a canvas's nodes may have (sync spec §8, "A canvas's
 * histories"): `llm:<id>:<node>`, `text:<id>:<node>` and `chat:<id>:<node>`
 * for every node the canvas document holds, whatever the node's kind, nodes
 * in id order.
 */
export function canvasHistoryDocIds(canvasId: string, canvas: Y.Doc): string[] {
  return [...canvas.getMap<unknown>(CANVAS_NODES).keys()]
    .sort()
    .flatMap((nodeId) => [
      llmHistoryDocId(canvasId, nodeId),
      textHistoryDocId(canvasId, nodeId),
      chatHistoryDocId(canvasId, nodeId),
    ]);
}
