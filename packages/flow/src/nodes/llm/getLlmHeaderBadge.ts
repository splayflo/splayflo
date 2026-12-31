import type { LlmNodeStatus } from "./deriveStatus";

export function getLlmHeaderBadge(
  status: LlmNodeStatus,
  isStreaming: boolean,
  hasOutput: boolean
): string {
  if (isStreaming || status.phase === "streaming") {
    return "STREAMING";
  }
  if (status.phase === "incomplete") {
    return "IDLE";
  }
  if (status.phase === "error") {
    return "ERROR";
  }
  return hasOutput ? "COMPLETE" : "READY";
}
