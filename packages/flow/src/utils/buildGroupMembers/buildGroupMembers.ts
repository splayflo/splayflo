import { getNodeKind } from "@/utils/getNodeKind";
import type {
  GroupMember,
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";
import { nodeSize } from "@/utils/nodeSize/nodeSize";
import { orderByReadingOrder } from "@/utils/orderByReadingOrder/orderByReadingOrder";
import { renderedOutputs } from "@/utils/renderedOutputs/renderedOutputs";

/** Turns nodes into group members: kind, data, rendered outputs, reading order. */
export function buildGroupMembers(
  nodes: readonly GroupMemberNodeInput[],
  definitions: OutputDefinitions
): GroupMember[] {
  const boxes = nodes.map((node) => ({
    id: node.id,
    x: node.position.x,
    y: node.position.y,
    ...nodeSize(node),
    node,
  }));
  return orderByReadingOrder(boxes).map(({ node }) => ({
    id: node.id,
    kind: getNodeKind(node),
    data: node.data,
    outputs: renderedOutputs(node, definitions),
  }));
}
