import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { createMergeNodeState } from "./createMergeNodeState";
import { MergeNode } from "./MergeNode";
import type { MergeNodeConfig, MergeNodeState } from "./types";

const MERGE_UNDOABLE_DATA_KEYS = [
  "separator",
  "customSeparator",
] as const satisfies readonly (keyof MergeNodeState)[];

export function createMergeNodeDefinition(
  config: MergeNodeConfig
): FlowNodeSpec<MergeNodeState, "merge"> & { component: NodeTypes[string] } {
  function BoundMergeNode(props: NodeProps) {
    return (
      <MergeNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "merge",
    title: "Text Merge",
    defaultPosition: { x: -360, y: 300 },
    createState: createMergeNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle],
    undoableDataKeys: MERGE_UNDOABLE_DATA_KEYS,
    localDataKeys: ["value", "datatype"],
    component: BoundMergeNode,
  };
}
