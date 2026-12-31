import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { createMergeVideoNodeState } from "./createMergeVideoNodeState";
import { MergeVideoNode } from "./MergeVideoNode";
import type { MergeVideoNodeConfig, MergeVideoNodeState } from "./types";

const MERGE_VIDEO_UNDOABLE_DATA_KEYS = [
  "seamless",
  "loop",
] as const satisfies readonly (keyof MergeVideoNodeState)[];

export function createMergeVideoNodeDefinition(config: MergeVideoNodeConfig) {
  function BoundMergeVideoNode(props: NodeProps) {
    return (
      <MergeVideoNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "mergeVideo",
    title: "Merge Video",
    defaultPosition: { x: -360, y: 300 },
    createState: createMergeVideoNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle],
    undoableDataKeys: MERGE_VIDEO_UNDOABLE_DATA_KEYS,
    localDataKeys: ["media", "renderKey"],
    component: BoundMergeVideoNode,
  } satisfies FlowNodeSpec<MergeVideoNodeState, "mergeVideo"> & {
    component: NodeTypes[string];
  };
}
