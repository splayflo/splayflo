import type { FlowCanvasIndex } from "./types";

export function renameCanvasInIndex(
  index: FlowCanvasIndex,
  id: string,
  name: string
): FlowCanvasIndex {
  return {
    ...index,
    canvases: index.canvases.map((canvas) =>
      canvas.id === id ? { ...canvas, name } : canvas
    ),
  };
}
