import { Node } from "@splayflo/uikit";
import { X } from "@splayflo/uikit/icons";
import { useNodeId, useReactFlow } from "@xyflow/react";
import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";

/**
 * Header close button that deletes the node it lives in. Replaces the hidden
 * Delete-key affordance with a visible control (users didn't know the key
 * removed the node). Self-wires via the React Flow node context.
 */
export function NodeCloseButton({
  disabled,
  canDelete,
}: {
  disabled?: boolean;
  canDelete?: () => boolean;
} = {}) {
  const id = useNodeId();
  const { deleteElements, getNode } = useReactFlow();

  return (
    <Node.Action
      aria-label="Delete node"
      disabled={disabled}
      onClick={() => {
        if (!id || (canDelete && !canDelete())) {
          return;
        }
        const node = getNode(id);
        if (node && hasMediaLedgerEntries(node.data)) {
          return;
        }
        deleteElements({ nodes: [{ id }] });
      }}
      tone="danger"
    >
      <X />
    </Node.Action>
  );
}
