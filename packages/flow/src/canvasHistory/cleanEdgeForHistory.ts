import type { Edge } from "@xyflow/react";

/** An edge keeps its wiring, each key in its place; selection and the slice mark are transient. */
export function cleanEdgeForHistory(edge: Edge): Edge {
  const copy: Edge = { ...edge };
  Reflect.deleteProperty(copy, "selected");
  if (edge.data !== undefined) {
    const data = { ...edge.data };
    Reflect.deleteProperty(data, "sliceMarked");
    copy.data = data;
  }
  return copy;
}
