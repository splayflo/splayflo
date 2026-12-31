import type { XYPosition } from "@xyflow/react";
import { PASTE_OFFSET_PX } from "@/clipboard/constants";
import { flattenPastedNesting } from "@/clipboard/flattenPastedNesting/flattenPastedNesting";
import type {
  PlanPasteHistoryWrite,
  PlanPasteInput,
  PlanPasteResult,
} from "@/clipboard/types";
import { migrateTargetHandleAliases } from "@/editor/components/FlowEditor/migrateTargetHandleAliases";
import { reconcileNodeSizes } from "@/editor/components/FlowEditor/reconcileNodeSizes/reconcileNodeSizes";
import { migrateCameraInputEdges } from "@/nodes/llm/inputRouting/migrateCameraInputEdges";
import { remapReplaceReferences } from "@/nodes/replace/remapReplaceReferences";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { getNodeKind } from "@/utils/getNodeKind";
import { isRecord } from "@/utils/isRecord";
import { nodeSize } from "@/utils/nodeSize/nodeSize";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { remapEditVideo } from "./remapEditVideo";
import { remapPromptReferences } from "./remapPromptReferences";
import { remapSelectSource } from "./remapSelectSource";
import { remapWireBands } from "./remapWireBands";

export function planPaste(input: PlanPasteInput): PlanPasteResult {
  let skippedNodes = 0;
  let skippedEdges = 0;
  const survivingIds = new Set<string>();
  const payloadNodesById = new Map(
    input.payload.nodes.map((node) => [node.id, node])
  );
  const knownNodes = input.payload.nodes.flatMap((node) => {
    const kind = getNodeKind(node);
    if (
      kind === undefined ||
      input.registry.definitions.get(kind) === undefined
    ) {
      skippedNodes += 1;
      return [];
    }

    survivingIds.add(node.id);
    return [{ ...node, type: kind }];
  });

  const edgesWithSurvivingNodes = input.payload.edges.filter((edge) => {
    const keep = survivingIds.has(edge.source) && survivingIds.has(edge.target);
    if (!keep) {
      skippedEdges += 1;
    }
    return keep;
  });

  const detachedOrphans = knownNodes.map((node) => {
    if (node.parentId === undefined || survivingIds.has(node.parentId)) {
      return node;
    }

    const payloadParent = payloadNodesById.get(node.parentId);
    if (payloadParent === undefined) {
      const { parentId: _parentId, ...rest } = node;
      return rest;
    }
    return detachNodeFromFrame(node, payloadParent);
  });

  const flattenedNodes = flattenPastedNesting(detachedOrphans);
  if (flattenedNodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      pastedNodes: [],
      pastedEdges: [],
      skippedNodes,
      skippedEdges,
      rescueDelta: { x: 0, y: 0 },
      histories: [],
    };
  }

  const nodeIdMap = new Map<string, string>();
  for (const node of flattenedNodes) {
    nodeIdMap.set(node.id, input.idFactory());
  }

  const remappedNodes = flattenedNodes.flatMap((node) => {
    const mappedId = nodeIdMap.get(node.id);
    if (mappedId === undefined) {
      skippedNodes += 1;
      return [];
    }

    const mappedParentId =
      node.parentId === undefined ? undefined : nodeIdMap.get(node.parentId);
    const { id: _id, parentId: _parentId, ...rest } = node;
    const {
      generation: _generation,
      audioTakeChoices: _audioTakeChoices,
      ...data
    } = node.data;
    return [
      {
        ...rest,
        data: remapSelectSource(data, nodeIdMap),
        id: mappedId,
        ...(mappedParentId === undefined ? {} : { parentId: mappedParentId }),
      },
    ];
  });

  const edgeIdMap = new Map<string, string>();
  const remappedEdges = edgesWithSurvivingNodes.flatMap((edge) => {
    const source = nodeIdMap.get(edge.source);
    const target = nodeIdMap.get(edge.target);
    if (source === undefined || target === undefined) {
      skippedEdges += 1;
      return [];
    }

    const mappedId = input.idFactory();
    edgeIdMap.set(edge.id, mappedId);
    return [
      {
        ...edge,
        id: mappedId,
        source,
        target,
        selected: false,
      },
    ];
  });

  const migrated = migrateTargetHandleAliases(
    remappedNodes,
    migrateCameraInputEdges(remappedEdges),
    input.registry
  );
  skippedEdges += remappedEdges.length - migrated.edges.length;

  const remappedNodesById = new Map(
    remappedNodes.map((node) => [node.id, node])
  );
  const validEdges = migrated.edges.filter((edge) => {
    const source = remappedNodesById.get(edge.source);
    const target = remappedNodesById.get(edge.target);
    const valid =
      source !== undefined &&
      target !== undefined &&
      input.registry.isValidConnection(
        getNodeKind(source),
        edge.sourceHandle,
        getNodeKind(target),
        edge.targetHandle,
        {
          sourceData: isRecord(source.data) ? source.data : undefined,
        }
      );
    if (!valid) {
      skippedEdges += 1;
    }
    return valid;
  });

  const validEdgeIds = new Set(validEdges.map((edge) => edge.id));
  const copiedEdgeIds = new Map(
    [...edgeIdMap].filter(([, mapped]) => validEdgeIds.has(mapped))
  );
  const sizedNodes = reconcileNodeSizes(
    remappedNodes.map((node) => ({
      ...node,
      data: remapPromptReferences(
        remapEditVideo(
          remapReplaceReferences(node.data, copiedEdgeIds),
          copiedEdgeIds
        ),
        nodeIdMap,
        copiedEdgeIds,
        input.idFactory
      ),
    })),
    input.registry
  );
  const topLevelNodes = sizedNodes.filter(
    (node) => node.parentId === undefined
  );
  const baseBounds = topLevelNodes.reduce(
    (bounds, node) => ({
      minX: Math.min(bounds.minX, node.position.x),
      minY: Math.min(bounds.minY, node.position.y),
      maxX: Math.max(bounds.maxX, node.position.x + nodeSize(node).width),
      maxY: Math.max(bounds.maxY, node.position.y + nodeSize(node).height),
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY,
    }
  );
  const tentativeBounds = {
    x: baseBounds.minX + PASTE_OFFSET_PX,
    y: baseBounds.minY + PASTE_OFFSET_PX,
    width: baseBounds.maxX - baseBounds.minX,
    height: baseBounds.maxY - baseBounds.minY,
  };
  const intersectsVisibleFlow =
    tentativeBounds.x <=
      input.visibleFlowRect.x + input.visibleFlowRect.width &&
    tentativeBounds.x + tentativeBounds.width >= input.visibleFlowRect.x &&
    tentativeBounds.y <=
      input.visibleFlowRect.y + input.visibleFlowRect.height &&
    tentativeBounds.y + tentativeBounds.height >= input.visibleFlowRect.y;
  const rescueDelta: XYPosition =
    input.rescueDelta ??
    (intersectsVisibleFlow
      ? { x: 0, y: 0 }
      : {
          x:
            input.visibleFlowRect.x +
            input.visibleFlowRect.width / 2 -
            (tentativeBounds.x + tentativeBounds.width / 2),
          y:
            input.visibleFlowRect.y +
            input.visibleFlowRect.height / 2 -
            (tentativeBounds.y + tentativeBounds.height / 2),
        });
  const offset = input.n * PASTE_OFFSET_PX;
  const pastedNodes = sizedNodes.map((node) => {
    if (node.parentId !== undefined) {
      return { ...node, selected: true };
    }
    return {
      ...node,
      selected: true,
      position: {
        x: node.position.x + rescueDelta.x + offset,
        y: node.position.y + rescueDelta.y + offset,
      },
    };
  });
  const pastedEdges = remapWireBands(
    validEdges,
    { x: rescueDelta.x + offset, y: rescueDelta.y + offset },
    input.idFactory
  ).map((edge) => ({
    ...edge,
    selected: false,
  }));

  const histories: PlanPasteHistoryWrite[] = [];
  const audioChoices = new Map<string, Record<string, string>>();
  for (const [nodeId, history] of Object.entries(input.payload.histories)) {
    const mappedNodeId = nodeIdMap.get(nodeId);
    if (mappedNodeId === undefined) {
      continue;
    }
    const versionId = input.idFactory();
    if (
      history.kind === "llm" &&
      history.version.selectedTrackId !== undefined
    ) {
      audioChoices.set(mappedNodeId, {
        [versionId]: history.version.selectedTrackId,
      });
    }
    histories.push(
      history.kind === "llm"
        ? {
            kind: "llm",
            nodeId: mappedNodeId,
            versionId,
            version: history.version,
          }
        : {
            kind: "textEditor",
            nodeId: mappedNodeId,
            versionId,
            version: history.version,
          }
    );
  }

  const deselectedNodes = input.currentNodes.map((node) => ({
    ...node,
    selected: false,
  }));
  const deselectedEdges = input.currentEdges.map((edge) => ({
    ...edge,
    selected: false,
  }));

  const orderedPastedNodes = orderParentsFirst(
    pastedNodes.map((node) => {
      const audioTakeChoices = audioChoices.get(node.id);
      return audioTakeChoices === undefined
        ? node
        : {
            ...node,
            data: { ...node.data, audioTakeChoices },
          };
    })
  );

  return {
    nodes: [...deselectedNodes, ...orderedPastedNodes],
    edges: [...deselectedEdges, ...pastedEdges],
    pastedNodes: orderedPastedNodes,
    pastedEdges,
    skippedNodes,
    skippedEdges,
    rescueDelta,
    histories,
  };
}
