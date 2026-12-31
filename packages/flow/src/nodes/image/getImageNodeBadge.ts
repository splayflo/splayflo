import type { NodeState } from "@splayflo/uikit";

export function getImageNodeBadge(state: NodeState): string {
  switch (state) {
    case "running":
      return "Storing";
    case "complete":
      return "Image";
    case "error":
      return "Error";
    default:
      return "Empty";
  }
}
