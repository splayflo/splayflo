import type { Node } from "@xyflow/react";
import { readInputIntent } from "@/nodes/llm/inputRouting/readInputIntent";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { getNodeKind } from "@/utils/getNodeKind";

/**
 * The kinds of the nodes whose text reaches a Generate Video node: every
 * Inputs wire that is not excluded and is not the Camera Path itself, plus
 * whatever is wired to the system and user prompt sockets. An empty kind
 * stands for a node without one.
 */
export function textSourceKinds(input: {
  mediaInput: readonly LlmResolvedInput[];
  edges: readonly { id: string; data?: unknown }[];
  nodes: readonly Pick<Node, "id" | "data">[];
  promptConnections: readonly { source: string }[];
}): string[] {
  const ids = new Set<string>();
  for (const wire of input.mediaInput) {
    if (
      wire.datatype !== "cameraPath" &&
      readInputIntent(input.edges.find((edge) => edge.id === wire.edgeId)?.data)
        .kind !== "excluded"
    ) {
      ids.add(wire.sourceNodeId);
    }
  }
  for (const connection of input.promptConnections) {
    ids.add(connection.source);
  }
  return input.nodes
    .filter((node) => ids.has(node.id))
    .map((node) => getNodeKind(node) ?? "");
}
