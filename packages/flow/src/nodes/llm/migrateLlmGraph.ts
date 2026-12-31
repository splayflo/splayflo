import {
  formatModelRef,
  type HostId,
  type ModelSummary,
} from "@splayflo/models";
import type { Edge, Node } from "@xyflow/react";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { IsValidFlowConnectionFn } from "@/registry/types";
import { getNodeKind } from "@/utils/getNodeKind";
import { isRecord } from "@/utils/isRecord";
import { classifyLegacyLlmKind } from "./classifyLegacyLlmKind";
import { isGenerativeNodeKind } from "./isGenerativeNodeKind";
import { rewriteLegacyLlmNode } from "./rewriteLegacyLlmNode";

const LLM_OUT_HANDLE = "llm-out";

export function migrateLlmGraph(input: {
  nodes: Node[];
  edges: Edge[];
  models: readonly ModelSummary[];
  defaultHost?: HostId;
  histories: Readonly<Record<string, FlowLlmHistoryRecord | null>>;
  isValidConnection: IsValidFlowConnectionFn;
}): {
  nodes: Node[];
  edges: Edge[];
} {
  const migratedIds = new Set<string>();

  const nodes = input.nodes.map((node) => {
    const kind = getNodeKind(node);
    if (isGenerativeNodeKind(kind)) {
      return node;
    }
    if (kind !== "llm") {
      return node;
    }

    migratedIds.add(node.id);
    const modelValue = node.data.model;
    const modelId =
      typeof modelValue !== "string"
        ? undefined
        : input.defaultHost === undefined
          ? modelValue
          : formatModelRef(input.defaultHost, modelValue);
    const record = input.histories[node.id];
    const selectedVersion =
      record === undefined || record === null
        ? null
        : selectedLlmHistoryVersion(record);
    const generativeKind = classifyLegacyLlmKind({
      modelId,
      models: input.models,
      selectedVersion,
    });
    return rewriteLegacyLlmNode(node, generativeKind);
  });

  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const edges = input.edges.filter((edge) => {
    if (edge.sourceHandle !== LLM_OUT_HANDLE || !migratedIds.has(edge.source)) {
      return true;
    }
    const source = nodesById.get(edge.source);
    const target = nodesById.get(edge.target);
    return input.isValidConnection(
      getNodeKind(source),
      edge.sourceHandle,
      getNodeKind(target),
      edge.targetHandle,
      {
        sourceData: isRecord(source?.data) ? source.data : undefined,
      }
    );
  });

  return { nodes, edges };
}
