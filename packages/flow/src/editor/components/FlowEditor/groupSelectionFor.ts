import type { Node } from "@xyflow/react";
import { startNameEditing } from "@/stores/flowNameEditing";
import type { GroupRefusal } from "@/utils/canGroupSelection/canGroupSelection";
import { groupSelectedNodes } from "@/utils/groupSelectedNodes/groupSelectedNodes";

export const GROUP_REFUSAL_COPY: Record<GroupRefusal, string> = {
  "too-few": "Select at least two nodes to group them",
  "contains-frame": "Groups cannot contain other groups",
  "already-grouped": "Those nodes already belong to a group",
};

type GroupableReactFlow = {
  getNodes: () => Node[];
  setNodes: (update: Node[] | ((nodes: Node[]) => Node[])) => void;
};

/**
 * Builds the callback shared by Cmd+G and the temporary group's Group
 * button. The write runs as an updater: `setNodes` may not flush
 * synchronously, so building the grouped array from `getNodes()` up front
 * and writing that plain array would drop any other write queued in the
 * meantime. Running `groupSelectedNodes` again inside the updater applies it
 * against whatever React Flow actually holds when the queue flushes.
 *
 * Grouping is not recorded. It destroys nothing, and Ungroup puts it back —
 * whereas an undo would have to restore every member's rebased position,
 * which is not something history keeps.
 */
export function groupSelectionFor(
  reactFlow: GroupableReactFlow,
  notify: ((message: string) => void) | undefined
): () => void {
  return () => {
    const frameId = crypto.randomUUID();
    const refusal = groupSelectedNodes(reactFlow.getNodes(), frameId).refusal;
    if (refusal !== null) {
      notify?.(GROUP_REFUSAL_COPY[refusal]);
      return;
    }
    reactFlow.setNodes((nodes) => {
      const result = groupSelectedNodes(nodes, frameId);
      return result.refusal === null ? result.nodes : nodes;
    });
    startNameEditing(frameId);
  };
}
