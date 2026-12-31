import { isRecord } from "../utils/isRecord";
import type { FlowCanvasSnapshot } from "./types";

function isSnapshotNode(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isRecord(value.position) &&
    typeof value.position.x === "number" &&
    typeof value.position.y === "number" &&
    isRecord(value.data)
  );
}

function isSnapshotEdge(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.source === "string" &&
    typeof value.target === "string"
  );
}

function isSnapshotViewport(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.x === "number" &&
    typeof value.y === "number" &&
    typeof value.zoom === "number"
  );
}

export function isFlowCanvasSnapshot(
  value: unknown
): value is FlowCanvasSnapshot {
  return (
    isRecord(value) &&
    Array.isArray(value.nodes) &&
    value.nodes.every(isSnapshotNode) &&
    Array.isArray(value.edges) &&
    value.edges.every(isSnapshotEdge) &&
    (value.viewport === null || isSnapshotViewport(value.viewport))
  );
}
