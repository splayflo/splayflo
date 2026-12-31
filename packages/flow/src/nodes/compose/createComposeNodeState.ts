import type { ComposeNodeState } from "./types";

export function createComposeNodeState(): ComposeNodeState {
  return {
    kind: "compose",
    name: "",
    nameCleared: false,
    frame: "16:9",
    background: "transparent",
    marks: [],
    tagsShown: true,
    sceneNote: "",
    render: null,
    renderKey: null,
  };
}
