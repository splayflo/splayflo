import { readCompositionLayerSettings } from "@splayflo/uikit";
import { toMediaRef } from "@/assets/toMediaRef";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { isRecord } from "@/utils/isRecord";
import type { FaninEdge } from "@/utils/rankFaninEdges/rankFaninEdges";
import { COMPOSE_LAYER_KEY, COMPOSE_SOURCE_KEY } from "./constants";
import { readRenderKey } from "./readRenderKey";
import type { ComposeWire } from "./types";

/** The wires into compose-in in wire order, each with its stored layer settings (`edge.data.composeLayer`). */
export function composeWires(
  edges: readonly (FaninEdge & { data?: unknown })[],
  nodeId: string,
  inHandle: string,
  isLiveNode: (nodeId: string) => boolean
): readonly ComposeWire[] {
  const data = new Map(edges.map((edge) => [edge.id, edge.data]));
  return mergeWires(edges, nodeId, inHandle, isLiveNode).map((wire) => {
    const edgeData = data.get(wire.edgeId);
    const raw = isRecord(edgeData) ? edgeData[COMPOSE_LAYER_KEY] : undefined;
    const settings =
      raw === undefined ? null : (readCompositionLayerSettings(raw) ?? null);
    const pulledValue = isRecord(edgeData)
      ? edgeData[COMPOSE_SOURCE_KEY]
      : undefined;
    const pulled = toMediaRef(pulledValue);
    return {
      ...wire,
      settings,
      unreadable: raw !== undefined && settings === null,
      pulled: pulled?.kind === "image" ? pulled : null,
      pulledKey: pulled?.kind === "image" ? readRenderKey(pulledValue) : null,
    };
  });
}
