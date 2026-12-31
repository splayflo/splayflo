import type { HostId, ModelSummary } from "@splayflo/models";
import type { Edge, Node } from "@xyflow/react";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { migrateCameraInputEdges } from "@/nodes/llm/inputRouting/migrateCameraInputEdges";
import { migrateLlmSettingIntents } from "@/nodes/llm/inputRouting/migrateLlmSettingIntents";
import { migrateLlmGraph } from "@/nodes/llm/migrateLlmGraph";
import { migrateModelRefs } from "@/nodes/llm/migrateModelRefs";
import type { IsValidFlowConnectionFn } from "@/registry/types";
import type { Read } from "@/storage/types";
import { getNodeKind } from "@/utils/getNodeKind";

export type LegacyHydrateResult = {
  nodes: Node[];
  edges: Edge[];
  /** The migration changed the graph; an owner saves it. */
  changed: boolean;
};

/**
 * Migrates a canvas's legacy `llm` nodes to generative node kinds. It reads
 * each legacy node's history only to classify the node, and writes nothing:
 * the node's history hook drops the versions its new kind cannot hold, at
 * every open, so a failed write there is tried again at the next open. The
 * editor saves the migrated graph once (D9). A history read that rejects
 * rejects the hydrate, and the editor shows the canvas unmigrated.
 */
export async function hydrateLegacyLlmCanvas(input: {
  nodes: Node[];
  edges: Edge[];
  models: readonly ModelSummary[];
  defaultHost: HostId | undefined;
  isValidConnection: IsValidFlowConnectionFn;
  /** Local-only inspection classifies legacy nodes without upgrading saved fields. */
  preserveSavedData?: boolean;
  /** The open canvas's history reads. A lease's `histories` fits it. */
  histories: {
    hydrate: (
      kind: "llm",
      nodeId: string
    ) => Promise<Read<FlowLlmHistoryRecord>>;
  };
}): Promise<LegacyHydrateResult> {
  const histories: Record<string, FlowLlmHistoryRecord | null> = {};
  for (const node of input.nodes) {
    if (getNodeKind(node) !== "llm") {
      continue;
    }
    const read = await input.histories.hydrate("llm", node.id);
    // An unreadable record classifies like none. The node then says its
    // history could not be read, and nothing writes it (D12).
    histories[node.id] = read.kind === "present" ? read.value : null;
  }

  const cameraEdges = input.preserveSavedData
    ? input.edges
    : migrateCameraInputEdges(input.edges);
  const migrated = migrateLlmGraph({
    nodes: input.nodes,
    edges: cameraEdges,
    models: input.models,
    defaultHost: input.defaultHost,
    histories,
    isValidConnection: input.preserveSavedData
      ? () => true
      : input.isValidConnection,
  });
  if (input.preserveSavedData) {
    return { ...migrated, changed: false };
  }
  const refs = migrateModelRefs(migrated.nodes, input.defaultHost);
  const intent = migrateLlmSettingIntents(refs.nodes);
  return {
    nodes: intent.nodes,
    edges: migrated.edges,
    changed:
      Object.keys(histories).length > 0 ||
      refs.changed ||
      intent.changed ||
      cameraEdges !== input.edges,
  };
}
