import type { GroupWireConnection } from "@splayflo/uikit";
import type { FlowRegistry } from "@/registry/types";
import type { GroupMember } from "@/utils/groupWireTypes/groupWireTypes";
import { planGroupConnection } from "@/utils/planGroupConnection/planGroupConnection";

/**
 * Fill a new node's inputs in definition order. A member goes to the first
 * input with room for it, with the same fan-in and output rules as a drop on
 * an existing socket.
 */
export function planGroupNodeConnections(
  registry: FlowRegistry<Record<string, unknown>>,
  members: readonly GroupMember[],
  kind: string,
  nodeId: string
): GroupWireConnection[] {
  const definition = registry.definitions.get(kind);
  if (!definition) {
    return [];
  }

  const assigned = new Set<string>();
  const connections: GroupWireConnection[] = [];
  for (const handleId of definition.inputs) {
    const planned = planGroupConnection({
      members: members.filter((member) => !assigned.has(member.id)),
      target: { nodeId, kind, handleId },
      edges: [],
      registry,
    });
    for (const connection of planned) {
      assigned.add(connection.source);
      connections.push(connection);
    }
  }
  return connections;
}
