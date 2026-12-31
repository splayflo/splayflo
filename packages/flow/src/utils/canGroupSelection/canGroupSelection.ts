import type { Node } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { getNodeKind } from "@/utils/getNodeKind";

export type GroupRefusal = "too-few" | "contains-frame" | "already-grouped";

/**
 * Whether the current selection may become a group. Returns the refusal reason,
 * or `null` when grouping is allowed.
 *
 * "No nesting" is a `parentId` rule, not a kind rule. Refusing only on a
 * selected frame leaves two holes: selecting two members of an existing group
 * would reparent them onto a new frame, and a mixed selection would do the same
 * to the grouped half.
 */
export function canGroupSelection(
  selected: readonly Node[]
): GroupRefusal | null {
  if (selected.length < 2) {
    return "too-few";
  }
  if (selected.some((node) => getNodeKind(node) === GROUP_KIND)) {
    return "contains-frame";
  }
  if (selected.some((node) => node.parentId !== undefined)) {
    return "already-grouped";
  }
  return null;
}
