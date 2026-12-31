import { readLayerSettings, readObjectSettings } from "@splayflo/uikit";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import type { SceneWire } from "./types";

/**
 * The wires into one socket in wire order, each with that socket's settings:
 * a Scene wire's `edge.data.parallaxLayer`, a Moving things wire's
 * `edge.data.parallaxObject`. An old `parallaxRow` is not read.
 */
export function sceneWires(
  edges: readonly (FaninEdge & { data?: unknown })[],
  nodeId: string,
  handle: string,
  kind: "layer" | "object",
  isLiveNode: (nodeId: string) => boolean
): readonly SceneWire[] {
  const data = new Map(edges.map((edge) => [edge.id, edge.data]));
  return mergeWires(edges, nodeId, handle, isLiveNode).map((wire) => {
    const edgeData = data.get(wire.edgeId);
    const record = isRecord(edgeData) ? edgeData : {};
    return {
      ...wire,
      settings:
        kind === "layer"
          ? readLayerSettings(record.parallaxLayer)
          : readObjectSettings(record.parallaxObject),
    };
  });
}
