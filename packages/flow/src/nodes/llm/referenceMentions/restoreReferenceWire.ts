import type { PromptReferenceMention } from "@splayflo/uikit";
import type { Edge, Node } from "@xyflow/react";
import { readInputIntent } from "@/nodes/llm/inputRouting/readInputIntent";
import type { FansOutSourceFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import { readSelectedItem } from "@/nodes/select/selectedOutput";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import type { FlowRegistry } from "@/registry/types";
import { appendFlowEdge } from "@/utils/appendFlowEdge";
import { getNodeKind } from "@/utils/getNodeKind";
import { rankFaninEdges } from "@/utils/rankFaninEdges/rankFaninEdges";

type ReferenceRegistry = Pick<
  FlowRegistry<Record<string, unknown>>,
  | "handleDatatypes"
  | "dynamicOutputDatatypes"
  | "singleInputHandles"
  | "isValidConnection"
> & {
  definitions: ReadonlyMap<
    string,
    { inputs: readonly string[]; outputs: readonly string[] }
  >;
};

export type RestoreReferenceWireArgs = {
  edges: Edge[];
  getNode: (id: string) => Pick<Node, "id" | "data"> | undefined;
  registry: ReferenceRegistry;
  fansOutSource?: FansOutSourceFn;
  nodeId: string;
  handleId: string;
  mention: PromptReferenceMention;
  previousRank?: number;
};

/** Restore only this mention's wire. A stale repair returns the same edge list. */
export function restoreReferenceWire({
  edges,
  getNode,
  registry,
  fansOutSource,
  nodeId,
  handleId,
  mention,
  previousRank,
}: RestoreReferenceWireArgs): Edge[] {
  const source = getNode(mention.sourceId);
  const sourceKind = getNodeKind(source);
  const targetKind = getNodeKind(getNode(nodeId));
  const handle = mention.sourceHandle;
  if (
    !source ||
    source.id === nodeId ||
    !handle ||
    !sourceKind ||
    !targetKind ||
    !(
      registry.definitions.get(sourceKind)?.outputs.includes(handle) ||
      (sourceKind === "select" && readSelectedItem(source.data, handle))
    ) ||
    !registry.definitions.get(targetKind)?.inputs.includes(handleId) ||
    resolveOutputDatatype(registry, handle, source.data) !== mention.kind ||
    fansOutSource?.(source, handle) ||
    !registry.isValidConnection(sourceKind, handle, targetKind, handleId, {
      sourceData: source.data,
    })
  ) {
    return edges;
  }

  const sameId = edges.find((edge) => edge.id === mention.edgeId);
  const sameWire = edges.find(
    (edge) =>
      edge.source === source.id &&
      edge.sourceHandle === handle &&
      edge.target === nodeId &&
      edge.targetHandle === handleId
  );
  if (sameId || sameWire) {
    if (
      !sameId ||
      sameId !== sameWire ||
      readInputIntent(sameId.data).kind !== "excluded"
    ) {
      return edges;
    }
    return edges.map((edge) =>
      edge !== sameId
        ? edge
        : {
            ...edge,
            data: {
              ...edge.data,
              llmInputIntent: { version: 1, intent: { kind: "automatic" } },
            },
          }
    );
  }

  // Repair never replaces another wire, even if a restored canvas has an older socket.
  if (
    registry.singleInputHandles.has(handleId) &&
    edges.some(
      (edge) => edge.target === nodeId && edge.targetHandle === handleId
    )
  ) {
    return edges;
  }
  const connection = {
    source: source.id,
    sourceHandle: handle,
    target: nodeId,
    targetHandle: handleId,
  };
  const appended = appendFlowEdge(
    edges,
    connection,
    registry.singleInputHandles
  );
  const newWire = appended.at(-1);
  if (!newWire || appended.length !== edges.length + 1) {
    return edges;
  }
  const next = [...edges];
  const ranked =
    previousRank === undefined
      ? undefined
      : rankFaninEdges(edges, nodeId, handleId, (id) => !!getNode(id))[
          previousRank - 1
        ];
  next.splice(ranked ? edges.indexOf(ranked.edge) : edges.length, 0, {
    ...newWire,
    id: mention.edgeId,
  });
  return next;
}
