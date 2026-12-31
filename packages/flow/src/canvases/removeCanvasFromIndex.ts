import type { FlowCanvasIndex } from "./types";

export function removeCanvasFromIndex(
  index: FlowCanvasIndex,
  id: string
): FlowCanvasIndex {
  return {
    canvases: index.canvases.filter((canvas) => canvas.id !== id),
    lastActiveId: index.lastActiveId === id ? null : index.lastActiveId,
  };
}
