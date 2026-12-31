import { type ResolveViewerComparisonOrigin, toMediaRef } from "@splayflo/flow";
import type { Edge } from "@xyflow/react";
import {
  COALESCE_FALLBACK_HANDLE,
  COALESCE_OUT_HANDLE,
  COALESCE_PRIMARY_HANDLE,
  REPLACE_OUT_HANDLE,
  VIEWER_OUT_HANDLE,
} from "@/components/Flow/constants";
import { museResolveSourcePayload } from "@/components/Flow/llm/museResolveSourcePayload";

/** Follow the actual active route, never search unrelated histories by asset ID. */
export const resolveReplaceComparisonOrigin: ResolveViewerComparisonOrigin = ({
  nodes,
  edges,
  sourceId,
  sourceHandle,
}) => {
  const nodeIds = new Set<string>();
  const visited = new Set<string>();
  const incoming = (id: string, handle: string) =>
    edges.filter((edge) => edge.target === id && edge.targetHandle === handle);
  const read = (id: string, handle: string) => {
    nodeIds.add(id);
    const node = nodes.find((entry) => entry.id === id);
    return node ? museResolveSourcePayload(node, handle, {}, {}) : undefined;
  };
  const walk = (
    id: string,
    handle: string
  ): { ownerId: string; assetId: string } | null => {
    const key = `${id}:${handle}`;
    if (visited.has(key)) {
      return null;
    }
    visited.add(key);
    nodeIds.add(id);
    const node = nodes.find((entry) => entry.id === id);
    if (!node) {
      return null;
    }
    const materialized = toMediaRef(read(id, handle));
    if (materialized?.kind !== "image") {
      return null;
    }
    if (handle === REPLACE_OUT_HANDLE && node.data.kind === "replace") {
      return { ownerId: id, assetId: materialized.assetId };
    }
    let selected: Edge | undefined;
    if (handle === COALESCE_OUT_HANDLE && node.data.kind === "coalesce") {
      const primary = incoming(id, COALESCE_PRIMARY_HANDLE);
      const fallback = incoming(id, COALESCE_FALLBACK_HANDLE);
      if (primary.length > 1 || fallback.length > 1) {
        return null;
      }
      const p = primary[0];
      const f = fallback[0];
      const primaryValue = p ? read(p.source, p.sourceHandle ?? "") : undefined;
      if (f) {
        read(f.source, f.sourceHandle ?? "");
      }
      selected = primaryValue === undefined ? f : p;
    } else if (handle === VIEWER_OUT_HANDLE && node.data.kind === "viewer") {
      // Viewer may render a first item from many; that is not a single-value route.
      if (Array.isArray(node.data.value)) {
        return null;
      }
      const wires = incoming(id, "viewer-data");
      if (wires.length !== 1) {
        return null;
      }
      selected = wires[0];
    } else {
      return null;
    }
    if (!selected?.sourceHandle) {
      return null;
    }
    const origin = walk(selected.source, selected.sourceHandle);
    return origin?.assetId === materialized.assetId ? origin : null;
  };
  const result = walk(sourceId, sourceHandle);
  return {
    nodeIds: [...nodeIds],
    ownerId: result?.ownerId ?? null,
    assetId: result?.assetId ?? null,
    gallery:
      sourceHandle === REPLACE_OUT_HANDLE && result?.ownerId === sourceId,
  };
};
