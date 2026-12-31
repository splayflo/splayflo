import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { PickerNode } from "./PickerNode";
import type { PickerNodeConfig } from "./types";

export function createPickerNodeDefinition<
  TState extends Record<string, unknown>,
  TValue,
  TKind extends string = string,
>(
  config: PickerNodeConfig<TValue> & { stateCreator: () => TState } & {
    kind: TKind;
  }
): FlowNodeSpec<TState, TKind> & { component: NodeTypes[string] } {
  function BoundPickerNode(props: NodeProps) {
    return (
      <PickerNode<TValue>
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: config.kind,
    title: config.title,
    defaultPosition: config.defaultPosition ?? { x: -360, y: 0 },
    createState: config.stateCreator,
    inputs: [],
    outputs: [config.outHandle],
    // This definition does not declare any fields for undo.
    component: BoundPickerNode,
  };
}
