import type { NodeState } from "@splayflo/uikit";
import type { LlmNodeStatus } from "./deriveStatus";

export function getLlmNodeState(
  status: LlmNodeStatus,
  isStreaming: boolean,
  hasOutput: boolean
): NodeState {
  if (isStreaming || status.phase === "streaming") {
    return "running";
  }
  if (status.phase === "ready") {
    return hasOutput ? "complete" : "ready";
  }
  if (status.phase === "incomplete") {
    return hasOutput ? "complete" : "idle";
  }
  return "error";
}
