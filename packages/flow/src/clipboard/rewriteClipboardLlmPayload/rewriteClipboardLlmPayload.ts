import {
  formatModelRef,
  type HostId,
  type ModelSummary,
} from "@splayflo/models";
import type { FlowClipboardPayload } from "@/clipboard/types";
import { classifyLegacyLlmKind } from "@/nodes/llm/classifyLegacyLlmKind";
import { historyVersionMatchesKind } from "@/nodes/llm/historyVersionMatchesKind";
import { migrateLlmSettingIntents } from "@/nodes/llm/inputRouting/migrateLlmSettingIntents";
import { migrateModelRefs } from "@/nodes/llm/migrateModelRefs";
import { rewriteLegacyLlmNode } from "@/nodes/llm/rewriteLegacyLlmNode";
import { getNodeKind } from "@/utils/getNodeKind";

export function rewriteClipboardLlmPayload(
  payload: FlowClipboardPayload,
  models: readonly ModelSummary[],
  defaultHost: HostId | undefined
): FlowClipboardPayload {
  const histories = { ...payload.histories };
  const nodes = payload.nodes.map((node) => {
    if (getNodeKind(node) !== "llm") {
      return node;
    }

    const history = histories[node.id];
    const selectedVersion =
      history !== undefined && history.kind === "llm" ? history.version : null;
    const modelValue = node.data.model;
    const modelId =
      typeof modelValue !== "string"
        ? undefined
        : defaultHost === undefined
          ? modelValue
          : formatModelRef(defaultHost, modelValue);
    const kind = classifyLegacyLlmKind({
      modelId,
      models,
      selectedVersion,
    });
    let rewritten = rewriteLegacyLlmNode(node, kind);

    if (
      selectedVersion !== null &&
      !historyVersionMatchesKind(selectedVersion, kind)
    ) {
      delete histories[node.id];
      const { media: _media, ...data } = rewritten.data;
      rewritten = {
        ...rewritten,
        data: { ...data, media: null },
      };
    }

    return rewritten;
  });

  const refs = migrateModelRefs(nodes, defaultHost);
  return {
    ...payload,
    nodes: migrateLlmSettingIntents(refs.nodes).nodes,
    histories,
  };
}
