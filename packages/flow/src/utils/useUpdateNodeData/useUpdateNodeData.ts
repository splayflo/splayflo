import { type Node, useReactFlow } from "@xyflow/react";
import * as React from "react";

type NodePatchUpdater<TNode extends Node, TPatch> = (node: TNode) => TPatch;

/**
 * Returns a callback that patches the data of one node via React Flow's
 * setNodes. The patch applier is injected so domains with typed patches
 * keep their semantics. Other domains can pass
 * mergeNodeDataPatch.
 */
export function useUpdateNodeData<
  TNode extends Node,
  TPatch extends Record<string, unknown>,
>(
  nodeId: string,
  applyPatch: (node: TNode, patch: TPatch) => TNode
): (patch: TPatch | NodePatchUpdater<TNode, TPatch>) => void {
  const { setNodes } = useReactFlow<TNode>();

  return React.useCallback(
    (patch: TPatch | NodePatchUpdater<TNode, TPatch>) => {
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === nodeId
            ? applyPatch(
                node,
                typeof patch === "function" ? patch(node) : patch
              )
            : node
        )
      );
    },
    [setNodes, nodeId, applyPatch]
  );
}
