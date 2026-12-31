import type { NodeProps, NodeTypes } from "@xyflow/react";
import { PAIR_IN, PAIR_OUT } from "@/nodes/sequences/constants";
import type { FlowNodeSpec } from "@/registry/types";
import { PairNeighborsNode } from "./PairNeighborsNode";
import type { PairMode, PairNeighborsConfig } from "./types";

type NodeState = {
  kind: "pairNeighbors";
  name: string;
  nameCleared: boolean;
  mode: PairMode;
};

export function createPairNeighborsNodeDefinition(
  config: PairNeighborsConfig
): FlowNodeSpec<NodeState, "pairNeighbors"> & { component: NodeTypes[string] } {
  function Bound(props: NodeProps) {
    return (
      <PairNeighborsNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }
  return {
    kind: "pairNeighbors",
    title: "Pair neighbors",
    pickerGroup: "Combine",
    defaultPosition: { x: 360, y: 200 },
    initialWidth: 330,
    sizing: "hint",
    createState: () => ({
      kind: "pairNeighbors",
      name: "",
      nameCleared: false,
      mode: "adjacent",
    }),
    inputs: [PAIR_IN],
    requiredInputs: [PAIR_IN],
    outputs: [PAIR_OUT],
    outputLabels: { [PAIR_OUT]: "Frame pairs" },
    undoableDataKeys: ["mode"],
    component: Bound,
  };
}
