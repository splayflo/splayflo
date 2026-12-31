import type { Edge } from "@xyflow/react";
import type { Doc, Map as YMap } from "yjs";
import { EDGES_MAP, NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { CAPTURE_FRAME_IN } from "./constants";

export function documentHasCaptureWire(
  doc: Doc,
  nodeId: string,
  wire: Pick<Edge, "id" | "source" | "sourceHandle"> | undefined
): boolean {
  if (!(wire && doc.getMap(NODES_MAP).has(nodeId))) {
    return false;
  }
  const incoming = [...doc.getMap<YMap<unknown>>(EDGES_MAP).entries()].filter(
    ([, edge]) => edge.get("target") === nodeId
  );
  const [documentWire] = incoming;
  return (
    incoming.length === 1 &&
    documentWire !== undefined &&
    documentWire[0] === wire.id &&
    documentWire[1].get("source") === wire.source &&
    (documentWire[1].get("sourceHandle") ?? null) ===
      (wire.sourceHandle ?? null) &&
    documentWire[1].get("targetHandle") === CAPTURE_FRAME_IN
  );
}
