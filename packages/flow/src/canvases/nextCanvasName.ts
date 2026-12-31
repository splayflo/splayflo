import type { FlowCanvasMeta } from "./types";

const CANVAS_NAME_PATTERN = /^Canvas (\d+)$/;

export function nextCanvasName(canvases: FlowCanvasMeta[]): string {
  let max = 0;

  for (const canvas of canvases) {
    const match = CANVAS_NAME_PATTERN.exec(canvas.name);

    if (match?.[1]) {
      max = Math.max(max, Number.parseInt(match[1], 10));
    }
  }

  return `Canvas ${max + 1}`;
}
