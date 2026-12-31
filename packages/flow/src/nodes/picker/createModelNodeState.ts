export type ModelNodeState = {
  kind: "model";
  name: string;
  nameCleared: boolean;
  helpText: string;
  model: string;
};

/** Model picker state. The default model is domain config (open-router catalog). */
export function createModelNodeState(defaultModel: string): ModelNodeState {
  return {
    kind: "model",
    name: "",
    nameCleared: false,
    helpText: "Picker. Outputs a model to the wired LLM node.",
    model: defaultModel,
  };
}
