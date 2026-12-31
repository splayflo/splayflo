import type { NodeProps, NodeTypes } from "@xyflow/react";
import { isExcludedLlmInput } from "@/nodes/llm/inputRouting/isExcludedLlmInput";
import type { FlowNodeSpec } from "@/registry/types";
import { REPLACE_KEYS, REPLACE_KIND } from "./constants";
import { createReplaceNodeState } from "./createReplaceNodeState";
import { ReplaceNode } from "./ReplaceNode";
import type { ReplaceNodeConfig, ReplaceNodeState } from "./types";
export function createReplaceNodeDefinition(
  config: ReplaceNodeConfig
): FlowNodeSpec<ReplaceNodeState, "replace"> & {
  component: NodeTypes[string];
} {
  function BoundReplaceNode(props: NodeProps) {
    return (
      <ReplaceNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }
  return {
    kind: REPLACE_KIND,
    title: "Replace",
    defaultPosition: { x: 360, y: 300 },
    initialWidth: 624,
    sizing: "hint",
    createState: createReplaceNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle],
    requiredInputs: [config.inHandle],
    isExcludedInput: isExcludedLlmInput(config.inHandle),
    undoableDataKeys: REPLACE_KEYS,
    localDataKeys: ["media"],
    llmHistoryModality: "image",
    component: BoundReplaceNode,
  };
}
