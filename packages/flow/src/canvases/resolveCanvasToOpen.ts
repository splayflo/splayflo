import type { FlowCanvasIndex } from "./types";

export function resolveCanvasToOpen(index: FlowCanvasIndex): string | null {
  if (index.lastActiveId !== null) {
    const activeCanvas = index.canvases.find(
      (canvas) => canvas.id === index.lastActiveId
    );

    if (activeCanvas) {
      return activeCanvas.id;
    }
  }

  let latestCanvasId: string | null = null;
  let latestUpdatedAt = Number.NEGATIVE_INFINITY;

  for (const canvas of index.canvases) {
    if (canvas.updatedAt > latestUpdatedAt) {
      latestCanvasId = canvas.id;
      latestUpdatedAt = canvas.updatedAt;
    }
  }

  return latestCanvasId;
}
