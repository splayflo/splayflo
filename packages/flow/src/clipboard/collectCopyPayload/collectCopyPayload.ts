import type { Edge, Node } from "@xyflow/react";
import type { CanvasDoc } from "@/canvasDoc/types";
import { flowLlmHistoryFor } from "@/stores/flowLlmHistories";
import { flowTextEditorHistoryFor } from "@/stores/flowTextEditorHistories";
import { collectCanvasSelection } from "./collectCanvasSelection";

export function collectCopyPayload(
  nodes: readonly Node[],
  edges: readonly Edge[],
  sourceCanvasId: string,
  settle?: CanvasDoc["settle"]
) {
  return collectCanvasSelection(
    nodes,
    edges,
    (id) => flowLlmHistoryFor(sourceCanvasId, id),
    (id) => flowTextEditorHistoryFor(sourceCanvasId, id),
    settle
  );
}
