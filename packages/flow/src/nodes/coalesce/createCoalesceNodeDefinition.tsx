import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { CoalesceNode } from "./CoalesceNode";
import { createCoalesceNodeState } from "./createCoalesceNodeState";
import type { CoalesceNodeConfig, CoalesceNodeState } from "./types";

export function createCoalesceNodeDefinition(
  config: CoalesceNodeConfig
): FlowNodeSpec<CoalesceNodeState, "coalesce"> & {
  component: NodeTypes[string];
} {
  function BoundCoalesceNode(props: NodeProps) {
    return (
      <CoalesceNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "coalesce",
    title: "Coalesce",
    initialWidth: 288,
    initialHeight: 260,
    sizing: "hint",
    defaultPosition: { x: -360, y: 0 },
    createState: createCoalesceNodeState,
    inputs: [config.primaryHandle, config.fallbackHandle],
    outputs: [config.outHandle],
    // Only the base name keys: `value`/`datatype` are free-node output.
    localDataKeys: ["value", "datatype"],
    component: BoundCoalesceNode,
  };
}
