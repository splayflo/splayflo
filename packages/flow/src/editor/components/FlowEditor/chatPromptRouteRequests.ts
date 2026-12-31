import type { RouteRequest } from "@splayflo/uikit";
import type { InternalNode } from "@xyflow/react";
import { collectChatPromptConnections } from "@/nodes/chat/collectChatPromptConnections";

/** Include derived prompt connections in the same routing batch as real edges. */
export function chatPromptRouteRequests(
  nodes: ReadonlyMap<string, InternalNode>,
  textEditorKind: string
): RouteRequest[] {
  return collectChatPromptConnections(nodes, textEditorKind).map((link) => ({
    id: link.id,
    source: { point: link.source, side: "right", nodeId: link.sourceNodeId },
    target: { point: link.target, side: "left", nodeId: link.targetNodeId },
  }));
}
