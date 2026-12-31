import { findSeat, handleCentre } from "@splayflo/uikit";
import type { InternalNode, XYPosition } from "@xyflow/react";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { getNodeKind } from "@/utils/getNodeKind";
import { chatPromptSourceHandle } from "./chatPromptSourceHandle";
import { CHAT_NODE_KIND, CHAT_PROMPT_TARGET_HANDLE } from "./constants";
import { readChatNodeData } from "./readChatNodeData";

export type ChatPromptConnection = {
  id: string;
  blockId: string;
  source: XYPosition;
  target: XYPosition;
  sourceNodeId: string;
  targetNodeId: string;
  label: string;
};

/** Project stored prompt links only when both measured sockets are present. */
export function collectChatPromptConnections(
  nodes: ReadonlyMap<string, InternalNode>,
  textEditorKind: string
): ChatPromptConnection[] {
  const connections: ChatPromptConnection[] = [];
  for (const source of nodes.values()) {
    if (getNodeKind(source) !== CHAT_NODE_KIND) {
      continue;
    }
    const chat = readChatNodeData(source.data);
    for (const [blockId, targetId] of Object.entries(chat.promptLinks)) {
      const target = nodes.get(targetId);
      if (!target || getNodeKind(target) !== textEditorKind) {
        continue;
      }
      const sourceSeat = findSeat(
        source,
        chatPromptSourceHandle(blockId),
        "source"
      );
      const targetSeat = findSeat(target, CHAT_PROMPT_TARGET_HANDLE, "target");
      if (!(sourceSeat && targetSeat)) {
        continue;
      }
      connections.push({
        id: `chat-prompt-edge:${source.id}:${blockId}`,
        blockId,
        source: handleCentre(source.internals.positionAbsolute, sourceSeat),
        target: handleCentre(target.internals.positionAbsolute, targetSeat),
        sourceNodeId: source.id,
        targetNodeId: target.id,
        label: `${getSourceLabel(source)} prompt ${blockId} to ${getSourceLabel(target)}`,
      });
    }
  }
  return connections;
}
