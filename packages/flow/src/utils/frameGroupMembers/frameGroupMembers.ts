import { buildGroupMembers } from "@/utils/buildGroupMembers/buildGroupMembers";
import type {
  GroupMember,
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";

/**
 * A frame's members: its children. Their positions are relative to the frame,
 * which does not change the reading order. Importing nodes are left out, as
 * for the temporary group.
 */
export function frameGroupMembers(
  nodes: Iterable<GroupMemberNodeInput>,
  frameId: string,
  definitions: OutputDefinitions,
  importing: ReadonlySet<string>
): GroupMember[] {
  const picked: GroupMemberNodeInput[] = [];
  for (const node of nodes) {
    if (node.parentId === frameId && !importing.has(node.id)) {
      picked.push(node);
    }
  }
  return buildGroupMembers(picked, definitions);
}
