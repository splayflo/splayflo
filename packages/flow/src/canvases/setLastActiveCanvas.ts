import type { FlowCanvasIndex } from "./types";

export function setLastActiveCanvas(
  index: FlowCanvasIndex,
  id: string
): FlowCanvasIndex {
  return { ...index, lastActiveId: id };
}
