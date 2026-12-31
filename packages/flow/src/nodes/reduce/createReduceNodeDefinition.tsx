import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { createReduceNodeState } from "./createReduceNodeState";
import { ReduceNode } from "./ReduceNode";
import type { ReduceNodeConfig, ReduceNodeState } from "./types";

const REDUCE_UNDOABLE_DATA_KEYS = [
  "selector",
  "n",
] as const satisfies readonly (keyof ReduceNodeState)[];

export function createReduceNodeDefinition(
  config: ReduceNodeConfig
): FlowNodeSpec<ReduceNodeState, "reduce"> & { component: NodeTypes[string] } {
  function BoundReduceNode(props: NodeProps) {
    return (
      <ReduceNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "reduce",
    title: "Reduce",
    defaultPosition: { x: 360, y: 200 },
    createState: createReduceNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle],
    undoableDataKeys: REDUCE_UNDOABLE_DATA_KEYS,
    localDataKeys: ["value", "datatype", "count"],
    component: BoundReduceNode,
  };
}
