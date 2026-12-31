import type { NodeState } from "@splayflo/uikit";

import type { MergeStateInput } from "./types";

export function getMergeNodeState({
  wiredCount,
  hasValue,
}: MergeStateInput): NodeState {
  if (hasValue) {
    return "complete";
  }

  return wiredCount > 0 ? "ready" : "idle";
}
