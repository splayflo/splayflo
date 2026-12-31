import {
  getSourceLabel,
  projectSelectSource,
  readSelectedItems,
  type VideoSourceValue,
} from "@splayflo/flow/headless";
import type { createAgentOutputs } from "./agentOutput";
import { agentCard } from "./graph/agentCatalog";
import { dataOf, nodesOf } from "./graph/graphState";
import type { AgentWire } from "./graph/types";
import type { AgentCanvasRead } from "./types";

/** Supply the editor inventory builder with graph-resolved socket values. */
export function readAgentVideoInput(
  context: AgentCanvasRead,
  edge: AgentWire,
  wires: readonly AgentWire[],
  readOutput: ReturnType<typeof createAgentOutputs>,
  inputIndex: number
): VideoSourceValue[] {
  const node = nodesOf(context.graph.doc).get(edge.source);
  const card = agentCard(node?.get("type"));
  if (!(node && card)) {
    return [];
  }
  let data = dataOf(node)?.toJSON() ?? {};
  if (card.kind === "select") {
    const parents = wires.filter(
      (w) => w.target === edge.source && w.targetHandle === "select-in"
    );
    const [parent] = parents;
    if (!parent || parents.length !== 1) {
      return [];
    }
    data = projectSelectSource(data, parent.source, parent.sourceHandle);
  }
  const sourceLabel = getSourceLabel(
    { id: edge.source, type: card.kind, data },
    edge.sourceHandle,
    {
      kindTitleFor: () => card.title,
      outputLabelFor: (_, handle) => {
        const named = card.outputs.filter((o) => o.label !== o.handle);
        return named.length > 1
          ? (named.find((o) => o.handle === handle)?.label ?? "")
          : "";
      },
    }
  );
  const source = {
    edgeId: edge.id,
    inputIndex,
    sourceNodeId: edge.source,
    sourceLabel,
  };
  if (card.kind === "select" && edge.sourceHandle === "select-out") {
    return readSelectedItems(data).map((item) => ({
      ...source,
      shape: "collection",
      orderedItemId: item.versionId,
      datatype: item.datatype,
      payload: item.payload,
    }));
  }
  if (
    card.kind === "viewer" &&
    (Array.isArray(data.value) ||
      data.datatype === "image-collection" ||
      data.datatype === "video-collection")
  ) {
    return [];
  }
  const output = readOutput(edge.source, edge.sourceHandle);
  return output &&
    (output.kind === "text" ||
      output.kind === "image" ||
      output.kind === "video")
    ? [
        {
          ...source,
          datatype: output.kind,
          payload: output.kind === "text" ? output.text : output,
        },
      ]
    : [];
}
