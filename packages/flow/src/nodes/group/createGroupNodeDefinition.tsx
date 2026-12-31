import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { GROUP_KIND } from "./constants";
import { createGroupNodeState } from "./createGroupNodeState";
import { GroupNode } from "./GroupNode";
import type { GroupNodeState } from "./types";

/**
 * The group frame's registry spec. It is created from a selection, never
 * dropped onto an empty canvas, so it remains renderable but hidden from the
 * picker and edge-drop targets.
 */
export function createGroupNodeDefinition(): FlowNodeSpec<
  GroupNodeState,
  typeof GROUP_KIND
> & { component: NodeTypes[string] } {
  function BoundGroupNode(props: NodeProps) {
    return (
      <GroupNode
        data={props.data}
        id={props.id}
        selected={props.selected === true}
      />
    );
  }

  return {
    kind: GROUP_KIND,
    title: "Group",
    defaultPosition: { x: 0, y: 0 },
    createState: createGroupNodeState,
    inputs: [],
    outputs: [],
    hidden: true,
    // Only the base name keys: `dropActive` is drag-highlight view state.
    localDataKeys: ["dropActive"],
    component: BoundGroupNode,
  };
}
