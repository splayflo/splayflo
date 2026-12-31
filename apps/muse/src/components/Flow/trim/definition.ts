import type { FlowNodeDefinition } from "@splayflo/flow";
import { TRIM_IN, TRIM_OUT } from "@splayflo/uikit";
import { TrimFlowNode } from "./TrimFlowNode";

export const TRIM_DEFINITION = {
  kind: "trim",
  title: "Trim",
  pickerGroup: "Combine",
  defaultPosition: { x: -360, y: 300 },
  initialWidth: 384,
  sizing: "hint",
  inputs: [TRIM_IN],
  requiredInputs: [TRIM_IN],
  isExcludedInput: ({ targetHandle }) => targetHandle !== TRIM_IN,
  outputs: [TRIM_OUT],
  outputLabels: { [TRIM_OUT]: "Result" },
  undoableDataKeys: ["trimRange"],
  localDataKeys: ["media", "renderKey"],
  createState: () => ({
    kind: "trim",
    name: "",
    nameCleared: false,
    trimRange: null,
  }),
  component: TrimFlowNode,
} satisfies FlowNodeDefinition<Record<string, unknown>>;
