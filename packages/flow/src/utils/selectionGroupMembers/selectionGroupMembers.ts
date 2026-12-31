import { buildGroupMembers } from "@/utils/buildGroupMembers/buildGroupMembers";
import type {
  GroupMember,
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";

/**
 * The temporary group's members: the selected nodes. A node whose import is
 * still running is left out — until its file is stored, a media card draws
 * the image output whatever its real kind is.
 */
export function selectionGroupMembers(
  nodes: Iterable<GroupMemberNodeInput>,
  definitions: OutputDefinitions,
  importing: ReadonlySet<string>
): GroupMember[] {
  const picked: GroupMemberNodeInput[] = [];
  for (const node of nodes) {
    if (node.selected === true && !importing.has(node.id)) {
      picked.push(node);
    }
  }
  return buildGroupMembers(picked, definitions);
}
