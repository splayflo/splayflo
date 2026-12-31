import type { FlowCanvasIndex } from "@/canvases/types";
import { FLOW_CANVAS_INDEX_KEY } from "./constants";

/** Throws when storage refuses the write, so a list change can report it. */
export function writeCanvasIndex(
  index: FlowCanvasIndex,
  storage: Storage
): void {
  storage.setItem(FLOW_CANVAS_INDEX_KEY, JSON.stringify(index));
}
