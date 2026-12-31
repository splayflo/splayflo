import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowLlmHistoryVersion } from "./types";

export function completionForLlmHistoryVersion(
  nodeId: string,
  version: FlowLlmHistoryVersion
): FlowLlmCompletion {
  return {
    nodeId,
    text: version.text,
    // Reasoning is run-local: a restored version shows the answer only.
    reasoning: "",
    isStreaming: false,
    error: null,
    startedAt: version.startedAt,
    finishedAt: version.finishedAt,
  };
}
