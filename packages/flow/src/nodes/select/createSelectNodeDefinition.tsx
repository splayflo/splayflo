import type { NodeProps, NodeTypes } from "@xyflow/react";
import { SELECT_IN, SELECT_OUT } from "@/nodes/sequences/constants";
import type { FlowNodeSpec } from "@/registry/types";
import { SelectNode } from "./SelectNode";
import type { SelectNodeConfig, SelectPick } from "./types";

type SelectState = {
  kind: "select";
  name: string;
  nameCleared: boolean;
  picks: SelectPick[];
};

export function createSelectNodeDefinition(
  config: SelectNodeConfig
): FlowNodeSpec<SelectState, "select"> & { component: NodeTypes[string] } {
  function BoundSelectNode(props: NodeProps) {
    return <SelectNode {...props} config={config} />;
  }
  return {
    kind: "select",
    title: "Select",
    pickerGroup: "Combine",
    defaultPosition: { x: 360, y: 200 },
    createState: () => ({
      kind: "select",
      name: "",
      nameCleared: false,
      picks: [],
    }),
    inputs: [SELECT_IN],
    outputs: [SELECT_OUT],
    outputLabels: { [SELECT_OUT]: "Ordered images" },
    undoableDataKeys: ["picks"],
    // Selecting already-produced media never launches the costly producer.
    isExcludedInput: (edge) => edge.targetHandle === SELECT_IN,
    component: BoundSelectNode,
  };
}
