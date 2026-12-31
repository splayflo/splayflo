import type { GroupWireConnection } from "@splayflo/uikit";
import type { FlowRegistry } from "@/registry/types";
import type {
  GroupMember,
  GroupTarget,
} from "@/utils/groupWireTypes/groupWireTypes";
import type { FlowPathEdge } from "@/utils/hasFlowPath/hasFlowPath";

/**
 * Which members connect to one target socket, and through which output. The
 * preview draws this and the release applies it, so the two cannot differ.
 *
 * Rules, in order: a socket the registry closes to groups takes nothing; a
 * member never wires into itself; a member the target
 * already reaches would close a loop nobody pointed at, so it is skipped (one
 * downstream walk per call, equal to `hasFlowPath(edges, target, member)`);
 * the member's first rendered output that fits connects (every one that fits,
 * in output order, for a kind `groupAllOutputs` maps to this many-wire
 * socket); a many-wire socket takes every member left, a single socket only
 * the first.
 */
export function planGroupConnection(input: {
  members: readonly GroupMember[];
  target: GroupTarget;
  edges: readonly FlowPathEdge[];
  registry: Pick<
    FlowRegistry<Record<string, unknown>>,
    | "isValidConnection"
    | "singleInputHandles"
    | "groupExcludedHandles"
    | "groupAllOutputs"
  >;
}): GroupWireConnection[] {
  const { members, target, edges, registry } = input;
  if (registry.groupExcludedHandles.has(target.handleId)) {
    return [];
  }

  const reached = new Set<string>();
  const stack = [target.nodeId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || reached.has(current)) {
      continue;
    }
    reached.add(current);
    for (const edge of edges) {
      if (edge.source === current) {
        stack.push(edge.target);
      }
    }
  }

  const single = registry.singleInputHandles.has(target.handleId);
  const out: GroupWireConnection[] = [];
  for (const member of members) {
    if (member.id === target.nodeId || reached.has(member.id)) {
      continue;
    }
    const fitting = member.outputs.filter((handle) =>
      registry.isValidConnection(
        member.kind,
        handle,
        target.kind,
        target.handleId,
        {
          sourceData: member.data,
        }
      )
    );
    if (fitting.length === 0) {
      continue;
    }
    const allOutputs =
      !single &&
      member.kind !== undefined &&
      registry.groupAllOutputs[member.kind]?.has(target.handleId) === true;
    for (const output of allOutputs ? fitting : fitting.slice(0, 1)) {
      out.push({
        source: member.id,
        sourceHandle: output,
        target: target.nodeId,
        targetHandle: target.handleId,
      });
    }
    if (single) {
      break;
    }
  }
  return out;
}
