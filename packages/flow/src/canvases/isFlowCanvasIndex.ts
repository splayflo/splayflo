import { isRecord } from "../utils/isRecord";
import { isFlowCanvasMeta } from "./isFlowCanvasMeta";
import type { FlowCanvasIndex } from "./types";

export function isFlowCanvasIndex(value: unknown): value is FlowCanvasIndex {
  return (
    isRecord(value) &&
    Array.isArray(value.canvases) &&
    value.canvases.every(isFlowCanvasMeta) &&
    (value.lastActiveId === null || typeof value.lastActiveId === "string")
  );
}
