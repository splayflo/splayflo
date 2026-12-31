import type { FlowCanvasIndex } from "./types";

export function touchCanvasInIndex(
  index: FlowCanvasIndex,
  id: string,
  at: number
): FlowCanvasIndex {
  return {
    ...index,
    canvases: index.canvases.map((canvas) =>
      canvas.id === id ? { ...canvas, updatedAt: at } : canvas
    ),
  };
}
