import type { NodeState } from "@splayflo/uikit";

/** Sync picker: a picked value fully satisfies the node (idle → complete, no ready phase). */
export function getPickerNodeState(value: unknown): NodeState {
  if (value === null || value === undefined) {
    return "idle";
  }
  if (typeof value === "string" && value.length === 0) {
    return "idle";
  }
  return "complete";
}
