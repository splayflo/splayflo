export type ViewerNodeState = {
  kind: "viewer";
  name: string;
  nameCleared: boolean;
  helpText: string;
};

export function createViewerNodeState(): ViewerNodeState {
  return {
    kind: "viewer",
    name: "",
    nameCleared: false,
    helpText: "Renders the wired output. Markdown, JSON, and text supported.",
  };
}
