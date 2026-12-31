import type { Edge } from "@xyflow/react";

/** Run before alias validation so saved Camera wires are never discarded. */
export function migrateCameraInputEdges(edges: Edge[]): Edge[] {
  const cameras = edges.filter((edge) => edge.targetHandle === "llm-camera");
  if (cameras.length === 0) {
    return edges;
  }
  const result = edges.filter((edge) => edge.targetHandle !== "llm-camera");
  for (const edge of cameras) {
    const destination = result.findLastIndex(
      (item) => item.target === edge.target && item.targetHandle === "llm-data"
    );
    result.splice(
      destination < 0
        ? Math.min(edges.indexOf(edge), result.length)
        : destination + 1,
      0,
      {
        ...edge,
        targetHandle: "llm-data",
        data: {
          ...edge.data,
          llmInputIntent: {
            version: 1,
            intent: { kind: "explicit", role: "cameraPath" },
          },
        },
      }
    );
  }
  return result;
}
